import { handleOptions, jsonResponse } from '../_shared/cors.ts'
import { errorResponse, requireAdmin, requireUser, ResponseError } from '../_shared/auth.ts'
import { notifyUsers } from '../_shared/notify.ts'
import { activeUserIds, closePot, type DinnerRound } from '../_shared/rounds.ts'
import { dinnerDishKey, isPotOpen, isThumb } from '../_shared/vote.ts'
import {
  cleanFreeFormMeal,
  noteUrl,
  validateClearRound,
  validateEndTime,
  validateFreeFormMeal,
  validateRemoveDinner,
  validateReopenList,
} from '../_shared/menu.ts'

Deno.serve(async (req) => {
  const options = handleOptions(req)
  if (options) return options
  try {
    const body = await req.json() as {
      action?: string
      round_id?: string
      ends_at?: string
      meal_ids?: string[]
      name?: string
      note?: string
      /** Sent by app versions from before notes existed. */
      new_names?: string[]
      dinner_id?: string
      score?: number
    }

    // Everyone, including the admin, can add meals, vote, and take back their own meals.
    if (body.action === 'suggest' || body.action === 'vote' || body.action === 'remove_dinner') {
      const { admin, profile } = await requireUser(req)

      if (body.action === 'remove_dinner') {
        if (!body.dinner_id) throw new ResponseError('Choose a meal to remove.', 400)
        const { data: dinner } = await admin
          .from('round_dinners')
          .select('id, round_id, suggested_by')
          .eq('id', body.dinner_id)
          .maybeSingle()
        if (!dinner) throw new ResponseError('That meal was already removed.', 400)
        const round = await findRound(admin, dinner.round_id)
        const removeError = validateRemoveDinner({
          isAdmin: profile.is_admin,
          isMine: dinner.suggested_by === profile.id,
          potOpen: potOpen(round),
        })
        if (removeError) throw new ResponseError(removeError, 403)
        // Menus made by the old night planner can still point at this meal.
        const { error: nightError } = await admin
          .from('round_nights')
          .update({ kind: null, dinner_id: null })
          .eq('dinner_id', dinner.id)
        if (nightError) throw nightError
        const { error } = await admin.from('round_dinners').delete().eq('id', dinner.id)
        if (error) throw error
        return jsonResponse({ ok: true })
      }

      const round = await findRound(admin, body.round_id)
      if (!potOpen(round)) throw new ResponseError('The Pot is closed.', 400)

      if (body.action === 'suggest') {
        const mealId = body.meal_ids?.[0]
        if (mealId) {
          const { data: meal } = await admin.from('meals').select('id, name, is_archived').eq('id', mealId).maybeSingle()
          if (!meal || meal.is_archived) throw new ResponseError('Pick an active meal from the library.', 400)
          return jsonResponse({ dinner: await insertDinner(admin, round.id, profile.id, { name: meal.name, note: null, mealId: meal.id }) })
        }
        const typed = cleanFreeFormMeal(body.name ?? body.new_names?.[0], body.note)
        const typedError = validateFreeFormMeal(typed)
        if (typedError) throw new ResponseError(typedError, 400)
        // A typed name that is already a recipe uses that recipe instead of making a copy.
        const existing = await findMealByName(admin, typed.name)
        const dinner = await insertDinner(admin, round.id, profile.id, {
          name: existing?.name ?? typed.name,
          note: typed.note,
          mealId: existing?.id ?? null,
        })
        return jsonResponse({ dinner })
      }

      if (!body.dinner_id || !isThumb(body.score)) {
        throw new ResponseError('Vote thumbs up or thumbs down.', 400)
      }
      const { data: dinner } = await admin
        .from('round_dinners')
        .select('id, round_id')
        .eq('id', body.dinner_id)
        .maybeSingle()
      if (!dinner || dinner.round_id !== round.id) throw new ResponseError('That meal is not in this Pot.', 400)
      const { error } = await admin.from('round_votes').upsert({
        dinner_id: dinner.id,
        user_id: profile.id,
        score: body.score,
        updated_at: new Date().toISOString(),
      })
      if (error) throw error
      return jsonResponse({ ok: true })
    }

    const { admin, profile } = await requireAdmin(req)

    if (body.action === 'start') {
      const endError = validateEndTime(body.ends_at)
      if (endError) throw new ResponseError(endError, 400)
      const { data: current } = await admin
        .from('dinner_rounds')
        .select('id')
        .neq('status', 'published')
        .maybeSingle()
      if (current) throw new ResponseError('A round is already in progress.', 400)

      const endsAt = new Date(body.ends_at!).toISOString()
      const { data: round, error } = await admin
        .from('dinner_rounds')
        .insert({
          status: 'suggesting',
          suggest_closes_at: endsAt,
          vote_closes_at: endsAt,
          voting_opened_at: new Date().toISOString(),
          created_by: profile.id,
        })
        .select('*')
        .single()
      if (error || !round) throw error ?? new Error('Could not start the round.')

      await notifyUsers(admin, {
        userIds: await activeUserIds(admin),
        roundId: round.id,
        kind: 'round_started',
        title: 'Dinner round started',
        body: `Add meals to the Pot and vote. It closes ${formatEnd(endsAt)}.`,
        url: '/',
      })
      return jsonResponse({ round })
    }

    if (!body.round_id) throw new ResponseError('Choose a round.', 400)
    const round = await findRound(admin, body.round_id)

    if (body.action === 'clear_published_menu') {
      if (round.status !== 'published') throw new ResponseError('That list has not been shared.', 400)
      const { error } = await admin.from('dinner_rounds').delete().eq('id', round.id).eq('status', 'published')
      if (error) throw error
      return jsonResponse({ ok: true })
    }

    if (body.action === 'clear_round') {
      const clearError = validateClearRound({ isCook: profile.is_admin, status: round.status })
      if (clearError) throw new ResponseError(clearError, 400)
      const { data: cleared, error } = await admin
        .from('dinner_rounds')
        .delete()
        .eq('id', round.id)
        .neq('status', 'published')
        .select('id')
      if (error) throw error
      if (!cleared || cleared.length === 0) throw new ResponseError('That round has changed. Reload and try again.', 400)
      return jsonResponse({ ok: true })
    }

    // Moves the end time of an open Pot, or reopens a closed one.
    if (body.action === 'set_end') {
      if (round.status === 'published') throw new ResponseError('This round is finished. Start a new one.', 400)
      const endError = validateEndTime(body.ends_at)
      if (endError) throw new ResponseError(endError, 400)
      const endsAt = new Date(body.ends_at!).toISOString()
      const { data: updated, error } = await admin
        .from('dinner_rounds')
        .update({
          status: 'suggesting',
          suggest_closes_at: endsAt,
          vote_closes_at: endsAt,
          suggestions_closed_at: null,
        })
        .eq('id', round.id)
        .neq('status', 'published')
        .select('*')
        .single()
      if (error) throw error
      // Let the reminder and the closing notice go out again for the new end time.
      await admin.from('notification_log').delete().eq('round_id', round.id).in('kind', ['vote_reminder', 'vote_results'])
      return jsonResponse({ round: updated })
    }

    // Undoes sharing: the newest list becomes the current Pot again, with the meals and votes it still has.
    if (body.action === 'reopen_list') {
      const { data: current, error: currentError } = await admin
        .from('dinner_rounds')
        .select('id')
        .neq('status', 'published')
        .maybeSingle()
      if (currentError) throw currentError
      const { data: newest, error: newestError } = await admin
        .from('dinner_rounds')
        .select('id')
        .eq('status', 'published')
        .order('published_at', { ascending: false, nullsFirst: false })
        .limit(1)
        .maybeSingle()
      if (newestError) throw newestError
      const reopenError = validateReopenList({
        status: round.status,
        isNewest: newest?.id === round.id,
        roundInProgress: Boolean(current),
      }) ?? validateEndTime(body.ends_at)
      if (reopenError) throw new ResponseError(reopenError, 400)
      const endsAt = new Date(body.ends_at!).toISOString()
      const { data: reopened, error } = await admin
        .from('dinner_rounds')
        .update({
          status: 'suggesting',
          suggest_closes_at: endsAt,
          vote_closes_at: endsAt,
          suggestions_closed_at: null,
          published_at: null,
        })
        .eq('id', round.id)
        .eq('status', 'published')
        .select('*')
        .maybeSingle()
      if (error) throw error
      if (!reopened) throw new ResponseError('That list has changed. Reload and try again.', 400)
      // Let the reminder, the closing notice, and the shared-list notice go out again.
      await admin
        .from('notification_log')
        .delete()
        .eq('round_id', round.id)
        .in('kind', ['vote_reminder', 'vote_results', 'menu_published'])
      return jsonResponse({ round: reopened })
    }

    if (body.action === 'close_pot') {
      if (round.status !== 'suggesting') throw new ResponseError('The Pot is not open.', 400)
      return jsonResponse({ round: await closePot(admin, round.id) })
    }

    if (body.action === 'publish') {
      if (round.status !== 'results') throw new ResponseError('Close the Pot before sharing the list.', 400)
      const { count } = await admin
        .from('round_dinners')
        .select('id', { count: 'exact', head: true })
        .eq('round_id', round.id)
      if (!count) throw new ResponseError('Keep at least one meal before sharing the list.', 400)
      await saveTypedMeals(admin, round.id)
      const { data: published, error } = await admin
        .from('dinner_rounds')
        .update({ status: 'published', published_at: new Date().toISOString() })
        .eq('id', round.id)
        .eq('status', 'results')
        .select('*')
        .single()
      if (error) throw error
      await notifyUsers(admin, {
        userIds: await activeUserIds(admin),
        roundId: round.id,
        kind: 'menu_published',
        title: 'Meals chosen',
        body: 'See what we are making.',
        url: '/',
      })
      return jsonResponse({ round: published })
    }

    throw new ResponseError('Unknown action.', 400)
  } catch (error) {
    return errorResponse(error)
  }
})

function potOpen(round: DinnerRound): boolean {
  return isPotOpen({ now: new Date(), endsAt: new Date(round.vote_closes_at), status: round.status })
}

function formatEnd(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
}

async function findRound(admin: Awaited<ReturnType<typeof requireUser>>['admin'], roundId?: string): Promise<DinnerRound> {
  const query = admin.from('dinner_rounds').select('*')
  const { data, error } = roundId
    ? await query.eq('id', roundId).maybeSingle()
    : await query.neq('status', 'published').maybeSingle()
  if (error || !data) throw new ResponseError('No dinner round is in progress.', 400)
  return data as DinnerRound
}

type Admin = Awaited<ReturnType<typeof requireUser>>['admin']

async function findMealByName(admin: Admin, name: string): Promise<{ id: string; name: string } | null> {
  const escaped = name.replace(/[%_\\]/g, '\\$&')
  const { data: meals, error } = await admin
    .from('meals')
    .select('id, name')
    .eq('is_archived', false)
    .ilike('name', escaped)
    .order('created_at')
    .limit(20)
  if (error) throw error
  return (meals ?? []).find((meal) => meal.name.toLowerCase() === name.toLowerCase()) ?? null
}

/** Meals typed by hand become recipes only when they are still on the list the admin shares. */
async function saveTypedMeals(admin: Admin, roundId: string) {
  const { data: dinners, error } = await admin
    .from('round_dinners')
    .select('id, display_name, note, round_dinner_dishes(meal_id)')
    .eq('round_id', roundId)
  if (error) throw error
  for (const dinner of dinners ?? []) {
    if (dinner.round_dinner_dishes.length > 0) continue
    let meal = await findMealByName(admin, dinner.display_name)
    if (!meal) {
      const { data: created, error: mealError } = await admin
        .from('meals')
        .insert({ name: dinner.display_name, source_text: dinner.note, source_url: noteUrl(dinner.note) })
        .select('id, name')
        .single()
      if (mealError) throw mealError
      meal = created
    }
    await insertDish(admin, dinner.id, meal!)
  }
}

async function insertDish(admin: Admin, dinnerId: string, meal: { id: string; name: string }) {
  const { error } = await admin
    .from('round_dinner_dishes')
    .insert({ dinner_id: dinnerId, meal_id: meal.id, dish_name: meal.name, sort_order: 0 })
  if (error) throw error
}

async function insertDinner(
  admin: Admin,
  roundId: string,
  userId: string,
  meal: { name: string; note: string | null; mealId: string | null },
) {
  const dishKey = meal.mealId ? dinnerDishKey([meal.mealId]) : `name:${meal.name.toLowerCase()}`
  const { data: existing } = await admin
    .from('round_dinners')
    .select('id')
    .eq('round_id', roundId)
    .eq('dish_key', dishKey)
    .maybeSingle()
  if (existing) throw new ResponseError('That meal is already in the Pot.', 400)

  const { data: dinner, error } = await admin
    .from('round_dinners')
    .insert({
      round_id: roundId,
      suggested_by: userId,
      display_name: meal.name,
      dish_key: dishKey,
      note: meal.note,
      from_pot: true,
    })
    .select('*')
    .single()
  if (error || !dinner) throw error ?? new Error('Could not add that meal.')
  if (meal.mealId) await insertDish(admin, dinner.id, { id: meal.mealId, name: meal.name })
  return dinner
}
