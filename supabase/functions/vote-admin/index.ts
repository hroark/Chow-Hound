import { handleOptions, jsonResponse } from '../_shared/cors.ts'
import { errorResponse, requireAdmin, requireUser, ResponseError } from '../_shared/auth.ts'
import { notifyUsers } from '../_shared/notify.ts'
import { closeSession, maybeCloseIfComplete } from '../_shared/votes.ts'

Deno.serve(async (req) => {
  const options = handleOptions(req)
  if (options) return options
  try {
    const body = await req.json() as {
      action: 'open' | 'close' | 'cancel' | 'after_vote'
      session_id?: string
      meal_ids?: string[]
      opens_at?: string
      closes_at?: string
      winner_count?: number
    }

    if (body.action === 'after_vote') {
      const { admin } = await requireUser(req)
      const { data: open } = await admin.from('vote_sessions').select('id').eq('status', 'open').maybeSingle()
      if (open) await maybeCloseIfComplete(admin, open.id)
      return jsonResponse({ ok: true })
    }

    const { admin, profile } = await requireAdmin(req)

    if (body.action === 'open') {
      const mealIds = body.meal_ids ?? []
      if (mealIds.length < 6 || mealIds.length > 10) {
        throw new ResponseError('Pick 6 to 10 active meals.', 400)
      }
      if (!body.opens_at || !body.closes_at) throw new ResponseError('Set opening and closing times.', 400)
      const opens = new Date(body.opens_at)
      const closes = new Date(body.closes_at)
      if (!(closes.getTime() > opens.getTime())) throw new ResponseError('Close must be after open.', 400)

      const { data: meals } = await admin.from('meals').select('id, is_archived').in('id', mealIds)
      if ((meals ?? []).length !== mealIds.length || (meals ?? []).some((meal) => meal.is_archived)) {
        throw new ResponseError('Every ballot meal must be an active meal.', 400)
      }
      const { data: existingOpen } = await admin.from('vote_sessions').select('id').eq('status', 'open').maybeSingle()
      if (existingOpen) throw new ResponseError('A meal vote is already open.', 400)

      const openNow = opens.getTime() <= Date.now()
      const { data: session, error } = await admin
        .from('vote_sessions')
        .insert({
          type: 'meal',
          status: openNow ? 'open' : 'draft',
          opens_at: opens.toISOString(),
          closes_at: closes.toISOString(),
          winner_count: body.winner_count ?? 3,
          created_by: profile.id,
        })
        .select('*')
        .single()
      if (error || !session) throw error ?? new Error('Could not create vote.')

      await admin.from('vote_candidates').insert(
        mealIds.map((mealId, index) => ({
          session_id: session.id,
          meal_id: mealId,
          sort_order: index,
        })),
      )

      if (openNow) {
        const { data: users } = await admin.from('profiles').select('id').eq('is_active', true)
        await notifyUsers(admin, {
          userIds: (users ?? []).map((user) => user.id),
          sessionId: session.id,
          kind: 'vote_open',
          title: 'Chow Hound vote is open',
          body: 'Score each meal Yes, Maybe, or No.',
          url: '/vote',
        })
      }
      return jsonResponse({ session })
    }

    if (!body.session_id) throw new ResponseError('session_id is required.', 400)

    if (body.action === 'close') {
      const session = await closeSession(admin, body.session_id)
      return jsonResponse({ session })
    }

    if (body.action === 'cancel') {
      const { data: session } = await admin.from('vote_sessions').select('*').eq('id', body.session_id).single()
      if (!session || session.status !== 'open') throw new ResponseError('Only an open vote can be cancelled.', 400)
      await admin.from('vote_candidates').update({ is_winner: false }).eq('session_id', session.id)
      const { data: cancelled } = await admin
        .from('vote_sessions')
        .update({ status: 'cancelled', closed_at: new Date().toISOString() })
        .eq('id', session.id)
        .select('*')
        .single()
      return jsonResponse({ session: cancelled })
    }

    throw new ResponseError('Unknown action.', 400)
  } catch (error) {
    return errorResponse(error)
  }
})
