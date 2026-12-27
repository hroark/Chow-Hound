import { handleOptions, jsonResponse } from '../_shared/cors.ts'
import { errorResponse, privilegedKeys, requestCredential, serviceClient } from '../_shared/auth.ts'
import { notifyUsers } from '../_shared/notify.ts'
import { closeSuggestions, closeVoting, unfinishedVoterIds } from '../_shared/rounds.ts'
import { reminderInstant, shouldCloseSuggestions, shouldCloseVoting, shouldSendReminder } from '../_shared/vote.ts'
import { closeSession } from '../_shared/votes.ts'

Deno.serve(async (req) => {
  const options = handleOptions(req)
  if (options) return options
  try {
    const credential = requestCredential(req)
    const allowed = Boolean(credential) && privilegedKeys().includes(credential)
    if (!allowed) return jsonResponse({ error: 'Unauthorized' }, 401)

    const admin = serviceClient()
    const now = new Date()

    const { data: suggesting } = await admin.from('dinner_rounds').select('*').eq('status', 'suggesting')
    for (const round of suggesting ?? []) {
      if (shouldCloseSuggestions({ now, suggestClosesAt: new Date(round.suggest_closes_at) })) {
        await closeSuggestions(admin, round.id)
      }
    }

    const { data: voting } = await admin.from('dinner_rounds').select('*').eq('status', 'voting')
    for (const round of voting ?? []) {
      const voteClosesAt = new Date(round.vote_closes_at)
      const votingOpenedAt = new Date(round.voting_opened_at ?? round.suggest_closes_at)
      if (shouldSendReminder({
        now,
        votingOpenedAt,
        voteClosesAt,
        alreadySent: false,
      }) && now.getTime() >= reminderInstant(votingOpenedAt, voteClosesAt).getTime()) {
        await notifyUsers(admin, {
          userIds: await unfinishedVoterIds(admin, round.id),
          roundId: round.id,
          kind: 'vote_reminder',
          title: 'Voting reminder',
          body: 'Finish voting on the dinners in the Pot.',
          url: '/vote',
        })
      }

      if (shouldCloseVoting({ now, voteClosesAt })) {
        await closeVoting(admin, round.id)
      }
    }

    const { data: openSessions } = await admin.from('vote_sessions').select('*').eq('status', 'open')
    for (const session of openSessions ?? []) {
      if (now.getTime() >= new Date(session.closes_at).getTime()) {
        await closeSession(admin, session.id)
      }
    }

    const { data: expired } = await admin
      .from('import_previews')
      .select('id, storage_path')
      .eq('status', 'ready')
      .lt('expires_at', now.toISOString())
    for (const preview of expired ?? []) {
      await admin.storage.from('import-zips').remove([preview.storage_path])
      await admin.from('import_previews').update({ status: 'expired' }).eq('id', preview.id)
    }

    return jsonResponse({ ok: true, ran_at: now.toISOString() })
  } catch (error) {
    return errorResponse(error)
  }
})
