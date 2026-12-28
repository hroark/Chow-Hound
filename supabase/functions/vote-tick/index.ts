import { handleOptions, jsonResponse } from '../_shared/cors.ts'
import { errorResponse, privilegedKeys, requestCredential, serviceClient } from '../_shared/auth.ts'
import { notifyUsers } from '../_shared/notify.ts'
import { closePot, unfinishedVoterIds } from '../_shared/rounds.ts'
import { shouldClosePot, shouldSendReminder } from '../_shared/vote.ts'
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

    const { data: open } = await admin.from('dinner_rounds').select('*').eq('status', 'suggesting')
    for (const round of open ?? []) {
      const endsAt = new Date(round.vote_closes_at)
      if (shouldClosePot({ now, endsAt })) {
        await closePot(admin, round.id)
        continue
      }
      if (shouldSendReminder({
        now,
        votingOpenedAt: new Date(round.voting_opened_at ?? round.created_at),
        voteClosesAt: endsAt,
        alreadySent: false,
      })) {
        await notifyUsers(admin, {
          userIds: await unfinishedVoterIds(admin, round.id),
          roundId: round.id,
          kind: 'vote_reminder',
          title: 'Voting reminder',
          body: 'Finish voting on the meals in the Pot.',
          url: '/',
        })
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
