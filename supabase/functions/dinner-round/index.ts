import { handleOptions, jsonResponse } from '../_shared/cors.ts'
import { errorResponse, requireAdmin, requireUser, ResponseError } from '../_shared/auth.ts'
import { notifyUsers } from '../_shared/notify.ts'
import {
  closeSuggestions,
  closeVoting,
  type DinnerRound,
} from '../_shared/rounds.ts'
import {
  canAcceptSuggestion,
  canAcceptVote,
  dinnerDishKey,
  dinnerDisplayName,
  isThumb,
} from '../_shared/vote.ts'
import {
  chicagoTodayYmd,
  isPublishedNightKind,
  validateClearRound,
  validatePublishedMenuActor,
  validatePublishedNightChanges,
  type PublishedNightChange,
} from '../_shared/menu.ts'

type DishInput = { meal_id?: string; name?: string }
type NightChangeInput = { planned_on?: string; kind?: string; dinner_id?: string | null }

Deno.serve(async (req) => {
  const options = handleOptions(req)
  if (options) return options
  try {
    const body = await req.json() as {
      action?: string
      round_id?: string
      dates?: string[]
      suggest_closes_at?: string
      vote_closes_at?: string
      meal_ids?: string[]
      new_names?: string[]
      dishes?: DishInput[]
      dinner_id?: string
      score?: number
      planned_on?: string
      kind?: 'dinner' | 'leftovers' | 'eating_out' | 'no_plan'
      nights?: NightChangeInput[]
    }

    if (body.action === 'suggest' || body.action === 'vote' || body.action === 'remove_dinner') {
      const { admin, profile } = await requireUser(req)
      if (body.action === 'remove_dinner') {
        if (!body.dinner_id) throw new ResponseError('Choose a dinner to remove.', 400)
        const { data: dinner } = await admin
          .from('round_dinners')
          .select('id, round_id, suggested_by, from_pot')
          .eq('id', body.dinner_id)
          .maybeSingle()
        if (!dinner || !dinner.from_pot) throw new ResponseError('That dinner is not in this Pot.', 400)
        const round = await currentRound(admin, dinner.round_id)
        const votingStillOpen = round.status === 'voting' && new Date().getTime() < new Date(round.vote_closes_at).getTime()
        if (round.status !== 'suggesting' && !votingStillOpen) {
          throw new ResponseError('A dinner can be removed only before voting closes.', 400)
        }
        if (dinner.suggested_by !== profile.id && !profile.is_admin) {
          throw new ResponseError('Only the person who suggested this dinner, or the cook, can remove it.', 403)
        }
        await admin.from('round_votes').delete().eq('dinner_id', dinner.id)
        const { error } = await admin.from('round_dinners').delete().eq('id', dinner.id)
        if (error) throw error
        return jsonResponse({ ok: true })
      }
      if (body.action === 'suggest') {
        const round = await currentRound(admin, body.round_id)
        if (!canAcceptSuggestion({
          now: new Date(),
          suggestClosesAt: new Date(round.suggest_closes_at),
          status: round.status,
        })) {
          throw new ResponseError('Suggestions are closed for this round.', 400)
        }
        const dishes = await resolveDishes(admin, body.meal_ids ?? [], body.new_names ?? [], body.dishes)
        const dinner = await insertDinner(admin, round.id, profile.id, dishes, true)
        return jsonResponse({ dinner })
      }

      const round = await currentRound(admin, body.round_id)
      if (!canAcceptVote({
        now: new Date(),
        voteClosesAt: new Date(round.vote_closes_at),
        status: round.status,
      })) {
        throw new ResponseError('Voting is closed.', 400)
      }
      if (!body.dinner_id || !isThumb(body.score)) {
        throw new ResponseError('Vote thumbs up or thumbs down.', 400)
      }
      const { data: dinner } = await admin
        .from('round_dinners')
        .select('id, round_id, from_pot')
        .eq('id', body.dinner_id)
        .maybeSingle()
      if (!dinner || dinner.round_id !== round.id || !dinner.from_pot) {
        throw new ResponseError('That dinner is not in this Pot.', 400)
      }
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

    if (body.action === 'republish_menu' || body.action === 'clear_published_menu' || body.action === 'add_published_dinner') {
      if (!body.round_id) throw new ResponseError('Choose a published menu.', 400)
      const published = await publishedRound(admin, body.round_id)
      const actorError = validatePublishedMenuActor({ isCook: profile.is_admin, status: published.status })
      if (actorError) throw new ResponseError(actorError, profile.is_admin ? 400 : 403)

      if (body.action === 'clear_published_menu') {
        const { error } = await admin.from('dinner_rounds').delete().eq('id', published.id).eq('status', 'published')
        if (error) throw error
        return jsonResponse({ ok: true })
      }

      if (body.action === 'add_published_dinner') {
        const dishes = await resolveDishes(admin, body.meal_ids ?? [], body.new_names ?? [], body.dishes)
        const dinner = await insertDinner(admin, published.id, profile.id, dishes, false)
        return jsonResponse({ dinner })
      }

      const changes = parsePublishedNightChanges(body.nights ?? [])
      const { data: dates } = await admin.from('round_dates').select('planned_on').eq('round_id', published.id)
      const roundDates = (dates ?? []).map((row) => row.planned_on)
      const changeError = validatePublishedNightChanges({
        isCook: profile.is_admin,
        status: published.status,
        todayChicago: chicagoTodayYmd(),
        roundDates,
        changes,
      })
      if (changeError) throw new ResponseError(changeError, 400)

      for (const change of changes) {
        if (change.kind !== 'dinner') continue
        const { data: dinner } = await admin
          .from('round_dinners')
          .select('id')
          .eq('id', change.dinner_id)
          .eq('round_id', published.id)
          .maybeSingle()
        if (!dinner) throw new ResponseError('That dinner is not available for this round.', 400)
      }
      for (const change of changes) {
        const { error } = await admin.from('round_nights').update({
          kind: change.kind,
          dinner_id: change.kind === 'dinner' ? change.dinner_id : null,
        }).eq('round_id', published.id).eq('planned_on', change.planned_on)
        if (error) throw error
      }

      const { data: nights } = await admin.from('round_nights').select('planned_on, kind').eq('round_id', published.id)
      if (!nights || nights.length === 0 || nights.some((night) => !night.kind)) {
        throw new ResponseError('Assign every night before republishing.', 400)
      }
      const { data: republished } = await admin
        .from('dinner_rounds')
        .update({ published_at: new Date().toISOString() })
        .eq('id', published.id)
        .eq('status', 'published')
        .select('*')
        .single()
      return jsonResponse({ round: republished })
    }

    if (body.action === 'start') {
      const dates = [...new Set((body.dates ?? []).map((value) => value.trim()).filter(Boolean))].sort()
      if (dates.length === 0) throw new ResponseError('Choose the dates to plan.', 400)
      if (!body.suggest_closes_at || !body.vote_closes_at) {
        throw new ResponseError('Set a suggestion deadline and a voting deadline.', 400)
      }
      const suggestCloses = new Date(body.suggest_closes_at)
      const voteCloses = new Date(body.vote_closes_at)
      if (!(voteCloses.getTime() > suggestCloses.getTime())) {
        throw new ResponseError('The voting deadline must be after the suggestion deadline.', 400)
      }
      const { data: current } = await admin
        .from('dinner_rounds')
        .select('id')
        .neq('status', 'published')
        .maybeSingle()
      if (current) throw new ResponseError('A round is already in progress.', 400)

      const { data: round, error } = await admin
        .from('dinner_rounds')
        .insert({
          status: 'suggesting',
          suggest_closes_at: suggestCloses.toISOString(),
          vote_closes_at: voteCloses.toISOString(),
          created_by: profile.id,
        })
        .select('*')
        .single()
      if (error || !round) throw error ?? new Error('Could not start the round.')

      await admin.from('round_dates').insert(dates.map((planned_on) => ({ round_id: round.id, planned_on })))
      await admin.from('round_nights').insert(dates.map((planned_on) => ({ round_id: round.id, planned_on })))

      const { data: users } = await admin.from('profiles').select('id').eq('is_active', true)
      await notifyUsers(admin, {
        userIds: (users ?? []).map((user) => user.id),
        roundId: round.id,
        kind: 'round_started',
        title: 'Dinner round started',
        body: 'Suggest a dinner for the Pot.',
        url: '/',
      })
      return jsonResponse({ round })
    }

    const round = await currentRound(admin, body.round_id)

    if (body.action === 'clear_round') {
      if (!body.round_id) throw new ResponseError('Choose the round to clear.', 400)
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

    if (body.action === 'extend_suggest') {
      if (round.status !== 'suggesting' && round.status !== 'empty') {
        throw new ResponseError('The suggestion deadline can be extended only before voting opens.', 400)
      }
      if (!body.suggest_closes_at) throw new ResponseError('Set a new suggestion deadline.', 400)
      const next = new Date(body.suggest_closes_at)
      if (!(next.getTime() > Date.now())) throw new ResponseError('The new suggestion deadline must be in the future.', 400)
      if (!(new Date(round.vote_closes_at).getTime() > next.getTime())) {
        throw new ResponseError('The suggestion deadline must stay before the voting deadline.', 400)
      }
      const { data: updated } = await admin
        .from('dinner_rounds')
        .update({
          status: 'suggesting',
          suggest_closes_at: next.toISOString(),
          suggestions_closed_at: null,
        })
        .eq('id', round.id)
        .select('*')
        .single()
      return jsonResponse({ round: updated })
    }

    if (body.action === 'extend_vote') {
      if (round.status !== 'voting') throw new ResponseError('The voting deadline can be extended only while voting is open.', 400)
      if (!body.vote_closes_at) throw new ResponseError('Set a new voting deadline.', 400)
      const next = new Date(body.vote_closes_at)
      if (!(next.getTime() > Date.now())) throw new ResponseError('The new voting deadline must be in the future.', 400)
      if (!(next.getTime() > new Date(round.suggest_closes_at).getTime())) {
        throw new ResponseError('The voting deadline must stay after the suggestion deadline.', 400)
      }
      await admin.from('notification_log').delete().eq('round_id', round.id).eq('kind', 'vote_reminder')
      const { data: updated } = await admin
        .from('dinner_rounds')
        .update({ vote_closes_at: next.toISOString() })
        .eq('id', round.id)
        .select('*')
        .single()
      return jsonResponse({ round: updated })
    }

    if (body.action === 'close_suggest') {
      if (round.status !== 'suggesting') throw new ResponseError('Suggestions are not open.', 400)
      return jsonResponse({ round: await closeSuggestions(admin, round.id) })
    }

    if (body.action === 'close_vote') {
      if (round.status !== 'voting') throw new ResponseError('Voting is not open.', 400)
      return jsonResponse({ round: await closeVoting(admin, round.id) })
    }

    if (body.action === 'start_plan') {
      if (round.status !== 'results' && round.status !== 'empty') {
        throw new ResponseError('Plan the menu after results, or when nothing was suggested.', 400)
      }
      const { data: updated } = await admin
        .from('dinner_rounds')
        .update({ status: 'planning' })
        .eq('id', round.id)
        .select('*')
        .single()
      return jsonResponse({ round: updated })
    }

    if (body.action === 'add_plan_dinner') {
      if (round.status !== 'planning' && round.status !== 'results' && round.status !== 'empty') {
        throw new ResponseError('Add a dinner while planning the menu.', 400)
      }
      const dishes = await resolveDishes(admin, body.meal_ids ?? [], body.new_names ?? [], body.dishes)
      const dinner = await insertDinner(admin, round.id, profile.id, dishes, false)
      return jsonResponse({ dinner })
    }

    if (body.action === 'save_night') {
      if (round.status !== 'planning' && round.status !== 'results' && round.status !== 'empty') {
        throw new ResponseError('Nights can be planned after voting closes.', 400)
      }
      if (!body.planned_on || !body.kind) throw new ResponseError('Choose a night and what to serve.', 400)
      if (body.kind === 'dinner') {
        if (!body.dinner_id) throw new ResponseError('Choose a dinner for that night.', 400)
        const { data: dinner } = await admin
          .from('round_dinners')
          .select('id')
          .eq('id', body.dinner_id)
          .eq('round_id', round.id)
          .maybeSingle()
        if (!dinner) throw new ResponseError('That dinner is not available for this round.', 400)
      }
      const { error } = await admin.from('round_nights').update({
        kind: body.kind,
        dinner_id: body.kind === 'dinner' ? body.dinner_id : null,
      }).eq('round_id', round.id).eq('planned_on', body.planned_on)
      if (error) throw error
      return jsonResponse({ ok: true })
    }

    if (body.action === 'publish') {
      if (round.status !== 'planning' && round.status !== 'results' && round.status !== 'empty') {
        throw new ResponseError('Publish after the nights are planned.', 400)
      }
      const { data: nights } = await admin.from('round_nights').select('planned_on, kind').eq('round_id', round.id)
      if (!nights || nights.length === 0 || nights.some((night) => !night.kind)) {
        throw new ResponseError('Assign every night before publishing.', 400)
      }
      const { data: published } = await admin
        .from('dinner_rounds')
        .update({ status: 'published', published_at: new Date().toISOString() })
        .eq('id', round.id)
        .select('*')
        .single()
      const { data: users } = await admin.from('profiles').select('id').eq('is_active', true)
      await notifyUsers(admin, {
        userIds: (users ?? []).map((user) => user.id),
        roundId: round.id,
        kind: 'menu_published',
        title: 'Menu published',
        body: 'The dinner menu is ready.',
        url: '/',
      })
      return jsonResponse({ round: published })
    }

    throw new ResponseError('Unknown action.', 400)
  } catch (error) {
    return errorResponse(error)
  }
})

async function currentRound(admin: Awaited<ReturnType<typeof requireUser>>['admin'], roundId?: string): Promise<DinnerRound> {
  const query = admin.from('dinner_rounds').select('*')
  const { data, error } = roundId
    ? await query.eq('id', roundId).maybeSingle()
    : await query.neq('status', 'published').maybeSingle()
  if (error || !data) throw new ResponseError('No dinner round is in progress.', 400)
  return data as DinnerRound
}

async function publishedRound(admin: Awaited<ReturnType<typeof requireUser>>['admin'], roundId: string): Promise<DinnerRound> {
  const { data, error } = await admin.from('dinner_rounds').select('*').eq('id', roundId).maybeSingle()
  if (error || !data) throw new ResponseError('That published menu was not found.', 400)
  if (data.status !== 'published') throw new ResponseError('Only a published menu can be changed.', 400)
  return data as DinnerRound
}

function parsePublishedNightChanges(nights: NightChangeInput[]): PublishedNightChange[] {
  return nights.map((night) => {
    const plannedOn = night.planned_on?.trim() ?? ''
    if (!plannedOn || !isPublishedNightKind(night.kind)) {
      throw new ResponseError('Choose a night and what to serve.', 400)
    }
    return {
      planned_on: plannedOn,
      kind: night.kind,
      dinner_id: night.kind === 'dinner' ? night.dinner_id ?? null : null,
    }
  })
}

async function resolveDishes(
  admin: Awaited<ReturnType<typeof requireUser>>['admin'],
  mealIds: string[],
  newNames: string[],
  dishes?: DishInput[],
) {
  const resolved: { meal_id: string; dish_name: string }[] = []
  const inputs: DishInput[] = dishes && dishes.length > 0
    ? dishes
    : [
      ...mealIds.map((meal_id) => ({ meal_id })),
      ...newNames.map((name) => ({ name })),
    ]

  for (const input of inputs) {
    if (input.meal_id) {
      const { data: meal } = await admin.from('meals').select('id, name, is_archived').eq('id', input.meal_id).maybeSingle()
      if (!meal || meal.is_archived) throw new ResponseError('Pick an active meal from the library.', 400)
      if (!resolved.some((row) => row.meal_id === meal.id)) {
        resolved.push({ meal_id: meal.id, dish_name: meal.name })
      }
      continue
    }
    const name = input.name?.trim() ?? ''
    if (!name) throw new ResponseError('A new dish only needs a name.', 400)
    const meal = await findOrCreateMeal(admin, name)
    if (!resolved.some((row) => row.meal_id === meal.id)) {
      resolved.push({ meal_id: meal.id, dish_name: meal.name })
    }
  }

  if (resolved.length === 0) throw new ResponseError('Add at least one dish to the dinner.', 400)
  return resolved
}

async function findOrCreateMeal(
  admin: Awaited<ReturnType<typeof requireUser>>['admin'],
  name: string,
) {
  const escaped = name.replace(/[%_\\]/g, '\\$&')
  const { data: meals } = await admin
    .from('meals')
    .select('id, name, is_archived, created_at')
    .eq('is_archived', false)
    .ilike('name', escaped)
    .order('created_at')
    .limit(20)
  const existing = (meals ?? []).find((meal) => meal.name.toLowerCase() === name.toLowerCase())
  if (existing) return existing
  const { data: created, error } = await admin.from('meals').insert({ name }).select('id, name, is_archived, created_at').single()
  if (error || !created) throw error ?? new Error('Could not add that dish.')
  return created
}

async function insertDinner(
  admin: Awaited<ReturnType<typeof requireUser>>['admin'],
  roundId: string,
  userId: string,
  dishes: { meal_id: string; dish_name: string }[],
  fromPot: boolean,
) {
  const dishKey = dinnerDishKey(dishes.map((dish) => dish.meal_id))
  const displayName = dinnerDisplayName(dishes.map((dish) => dish.dish_name))
  const { data: existing } = await admin
    .from('round_dinners')
    .select('id')
    .eq('round_id', roundId)
    .eq('dish_key', dishKey)
    .maybeSingle()
  if (existing) throw new ResponseError('That dinner is already in this round.', 400)

  const { data: dinner, error } = await admin
    .from('round_dinners')
    .insert({
      round_id: roundId,
      suggested_by: userId,
      display_name: displayName,
      dish_key: dishKey,
      from_pot: fromPot,
    })
    .select('*')
    .single()
  if (error || !dinner) throw error ?? new Error('Could not add that dinner.')

  await admin.from('round_dinner_dishes').insert(
    dishes.map((dish, index) => ({
      dinner_id: dinner.id,
      meal_id: dish.meal_id,
      dish_name: dish.dish_name,
      sort_order: index,
    })),
  )
  return dinner
}
