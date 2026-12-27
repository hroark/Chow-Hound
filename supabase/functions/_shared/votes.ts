import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.112.4'
import { notifyUsers } from './notify.ts'

/** Old meal-vote close path. Dinner rounds use rounds.ts instead. */
export async function closeSession(admin: SupabaseClient, sessionId: string) {
  const { data: session, error } = await admin.from('vote_sessions').select('*').eq('id', sessionId).single()
  if (error || !session) throw new Error('Vote session not found.')
  if (session.status !== 'open') return session

  const { data: closed } = await admin
    .from('vote_sessions')
    .update({
      status: 'closed',
      closed_at: new Date().toISOString(),
      used_random_tie_break: false,
    })
    .eq('id', sessionId)
    .select('*')
    .single()

  const { data: profiles } = await admin.from('profiles').select('id').eq('is_active', true)
  await notifyUsers(admin, {
    userIds: (profiles ?? []).map((profile) => profile.id),
    sessionId,
    kind: 'vote_results',
    title: 'Chow Hound results',
    body: 'Vote results are in.',
    url: '/vote',
  })
  return closed
}

export async function maybeCloseIfComplete(_admin: SupabaseClient, _sessionId: string) {
  // Dinner-round voting stays open until the deadline or the cook closes it.
}
