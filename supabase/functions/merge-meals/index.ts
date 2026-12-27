import { handleOptions, jsonResponse } from '../_shared/cors.ts'
import { errorResponse, requireAdmin, ResponseError } from '../_shared/auth.ts'

Deno.serve(async (req) => {
  const options = handleOptions(req)
  if (options) return options
  try {
    const { admin } = await requireAdmin(req)
    const body = await req.json() as { survivor_id?: string; duplicate_ids?: string[] }
    const survivorId = body.survivor_id
    const duplicateIds = [...new Set(body.duplicate_ids ?? [])].filter((id) => id !== survivorId)
    if (!survivorId || duplicateIds.length === 0) {
      throw new ResponseError('Pick a survivor and at least one duplicate.', 400)
    }

    const { data: survivor } = await admin.from('meals').select('*').eq('id', survivorId).single()
    const { data: duplicates } = await admin.from('meals').select('*').in('id', duplicateIds)
    if (!survivor || (duplicates ?? []).length !== duplicateIds.length) {
      throw new ResponseError('Meal not found.', 404)
    }

    const sourceIds = [survivor.source_id, ...(duplicates ?? []).map((meal) => meal.source_id)].filter(Boolean)
    const uniqueSources = [...new Set(sourceIds)]
    if (uniqueSources.length > 1) {
      throw new ResponseError('These meals have different Recipe Keeper ids and cannot be merged.', 400)
    }

    for (const duplicate of duplicates ?? []) {
      await admin.from('meal_history').update({ meal_id: survivorId }).eq('meal_id', duplicate.id)
      const { data: duplicateCandidates } = await admin
        .from('vote_candidates')
        .select('id, session_id')
        .eq('meal_id', duplicate.id)
      for (const candidate of duplicateCandidates ?? []) {
        const { data: survivorCandidate } = await admin
          .from('vote_candidates')
          .select('id')
          .eq('session_id', candidate.session_id)
          .eq('meal_id', survivorId)
          .maybeSingle()
        if (survivorCandidate) {
          const { data: votes } = await admin.from('votes').select('*').eq('candidate_id', candidate.id)
          for (const vote of votes ?? []) {
            await admin.from('votes').upsert({
              candidate_id: survivorCandidate.id,
              user_id: vote.user_id,
              score: vote.score,
              updated_at: vote.updated_at,
            })
          }
          await admin.from('vote_candidates').delete().eq('id', candidate.id)
        } else {
          await admin.from('vote_candidates').update({ meal_id: survivorId }).eq('id', candidate.id)
        }
      }
      await admin.from('meal_messages').update({ meal_id: survivorId }).eq('meal_id', duplicate.id)
      const { data: duplicateDishes } = await admin
        .from('round_dinner_dishes')
        .select('dinner_id')
        .eq('meal_id', duplicate.id)
      for (const dish of duplicateDishes ?? []) {
        const { data: survivorDish } = await admin
          .from('round_dinner_dishes')
          .select('dinner_id')
          .eq('dinner_id', dish.dinner_id)
          .eq('meal_id', survivorId)
          .maybeSingle()
        if (survivorDish) {
          await admin.from('round_dinner_dishes').delete().eq('dinner_id', dish.dinner_id).eq('meal_id', duplicate.id)
        } else {
          await admin.from('round_dinner_dishes').update({ meal_id: survivorId }).eq('dinner_id', dish.dinner_id).eq('meal_id', duplicate.id)
        }
      }
      const { data: tags } = await admin.from('meal_tags').select('*').eq('meal_id', duplicate.id)
      for (const tag of tags ?? []) {
        await admin.from('meal_tags').upsert({
          meal_id: survivorId,
          tag_id: tag.tag_id,
          origin: tag.origin,
        })
      }
      await admin.from('meal_tags').delete().eq('meal_id', duplicate.id)
    }

    const favorite = survivor.is_favorite || (duplicates ?? []).some((meal) => meal.is_favorite)
    const rating = survivor.rating ?? (duplicates ?? []).map((meal) => meal.rating).find((value) => value !== null) ?? null
    const sourceId = survivor.source_id ?? uniqueSources[0] ?? null
    await admin.from('meals').update({
      is_favorite: favorite,
      rating,
      source_id: sourceId,
    }).eq('id', survivorId)
    await admin.from('meals').update({ is_archived: true, source_id: null }).in('id', duplicateIds)

    return jsonResponse({ ok: true })
  } catch (error) {
    return errorResponse(error)
  }
})
