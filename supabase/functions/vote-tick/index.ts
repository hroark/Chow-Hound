import { handleOptions, jsonResponse } from '../_shared/cors.ts'
import { errorResponse, serviceClient } from '../_shared/auth.ts'
import { notifyUsers } from '../_shared/notify.ts'
import { closeSession, maybeCloseIfComplete } from '../_shared/votes.ts'
import { reminderInstant } from '../../../src/shared/vote.ts'

Deno.serve(async (req) => {
  const options = handleOptions(req)
  if (options) return options
  try {
    const auth = req.headers.get('Authorization') ?? ''
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const cronSecret = Deno.env.get('CRON_SECRET')
    const allowed =
      (service && auth === `Bearer ${service}`) || (cronSecret && auth === `Bearer ${cronSecret}`)
    if (!allowed) return jsonResponse({ error: 'Unauthorized' }, 401)

    const admin = serviceClient()
    const now = new Date()

    const { data: drafts } = await admin.from('vote_sessions').select('*').eq('status', 'draft')
    for (const session of drafts ?? []) {
      if (new Date(session.opens_at).getTime() <= now.getTime()) {
        const { data: open } = await admin.from('vote_sessions').select('id').eq('status', 'open').maybeSingle()
        if (open) continue
        await admin.from('vote_sessions').update({ status: 'open' }).eq('id', session.id)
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
    }

    const { data: openSessions } = await admin.from('vote_sessions').select('*').eq('status', 'open')
    for (const session of openSessions ?? []) {
      const reminderAt = reminderInstant(new Date(session.opens_at), new Date(session.closes_at))
      if (now.getTime() >= reminderAt.getTime() && now.getTime() < new Date(session.closes_at).getTime()) {
        const { data: users } = await admin.from('profiles').select('id').eq('is_active', true)
        const unfinished: string[] = []
        for (const user of users ?? []) {
          const { data: candidates } = await admin.from('vote_candidates').select('id').eq('session_id', session.id)
          const ids = (candidates ?? []).map((row) => row.id)
          const { count } = await admin
            .from('votes')
            .select('candidate_id', { count: 'exact', head: true })
            .eq('user_id', user.id)
            .in('candidate_id', ids)
          if ((count ?? 0) < ids.length) unfinished.push(user.id)
        }
        await notifyUsers(admin, {
          userIds: unfinished,
          sessionId: session.id,
          kind: 'vote_reminder',
          title: 'Chow Hound reminder',
          body: 'The meal vote is still waiting on your scores.',
          url: '/vote',
        })
      }

      if (now.getTime() >= new Date(session.closes_at).getTime()) {
        await closeSession(admin, session.id)
      } else {
        await maybeCloseIfComplete(admin, session.id)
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
