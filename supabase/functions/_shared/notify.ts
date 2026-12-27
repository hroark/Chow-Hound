import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.112.4'
import { sendWebPush } from './webpush.ts'

export type NotifyKind =
  | 'vote_open'
  | 'vote_reminder'
  | 'vote_results'
  | 'test'
  | 'round_started'
  | 'menu_published'

export async function notifyUsers(
  admin: SupabaseClient,
  opts: {
    userIds: string[]
    sessionId?: string | null
    roundId?: string | null
    kind: NotifyKind
    title: string
    body: string
    url: string
  },
) {
  for (const userId of opts.userIds) {
    if (opts.roundId) {
      const { data: existing } = await admin
        .from('notification_log')
        .select('id')
        .eq('round_id', opts.roundId)
        .eq('user_id', userId)
        .eq('kind', opts.kind)
        .maybeSingle()
      if (existing) continue
    } else if (opts.sessionId) {
      const { data: existing } = await admin
        .from('notification_log')
        .select('id')
        .eq('session_id', opts.sessionId)
        .eq('user_id', userId)
        .eq('kind', opts.kind)
        .maybeSingle()
      if (existing) continue
    }

    const { data: subscriptions } = await admin
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', userId)

    for (const subscription of subscriptions ?? []) {
      try {
        const result = await sendWebPush(subscription, {
          title: opts.title,
          body: opts.body,
          url: opts.url,
        })
        if (result.gone) {
          await admin.from('push_subscriptions').delete().eq('id', subscription.id)
        }
      } catch (error) {
        console.error('push failed', userId, error instanceof Error ? error.message : error)
      }
    }

    await admin.from('notification_log').insert({
      session_id: opts.sessionId ?? null,
      round_id: opts.roundId ?? null,
      user_id: userId,
      kind: opts.kind,
    })
  }
}
