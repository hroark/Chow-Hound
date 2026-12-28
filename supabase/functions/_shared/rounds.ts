import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.112.4'
import { notifyUsers } from './notify.ts'
import { hasFinishedVoting } from './vote.ts'

export type DinnerRound = {
  id: string
  status: 'suggesting' | 'empty' | 'voting' | 'results' | 'planning' | 'published'
  suggest_closes_at: string
  vote_closes_at: string
  voting_opened_at: string | null
  suggestions_closed_at: string | null
  created_by: string
  created_at: string
  published_at: string | null
}

export async function activeUserIds(admin: SupabaseClient): Promise<string[]> {
  const { data } = await admin.from('profiles').select('id').eq('is_active', true)
  return (data ?? []).map((row) => row.id)
}

export async function potDinnerIds(admin: SupabaseClient, roundId: string): Promise<string[]> {
  const { data } = await admin
    .from('round_dinners')
    .select('id')
    .eq('round_id', roundId)
    .eq('from_pot', true)
    .order('created_at')
  return (data ?? []).map((row) => row.id)
}

export async function adminUserIds(admin: SupabaseClient): Promise<string[]> {
  const { data } = await admin.from('profiles').select('id').eq('is_active', true).eq('is_admin', true)
  return (data ?? []).map((row) => row.id)
}

export async function closePot(admin: SupabaseClient, roundId: string): Promise<DinnerRound> {
  const { data: closed, error } = await admin
    .from('dinner_rounds')
    .update({ status: 'results', suggestions_closed_at: new Date().toISOString() })
    .eq('id', roundId)
    .eq('status', 'suggesting')
    .select('*')
    .maybeSingle()
  if (error) throw error
  if (!closed) {
    const { data: round } = await admin.from('dinner_rounds').select('*').eq('id', roundId).maybeSingle()
    if (!round) throw new Error('Round not found.')
    return round as DinnerRound
  }

  await notifyUsers(admin, {
    userIds: await adminUserIds(admin),
    roundId,
    kind: 'vote_results',
    title: 'The Pot is closed',
    body: 'Choose which meals to make.',
    url: '/',
  })
  return closed as DinnerRound
}

export async function unfinishedVoterIds(admin: SupabaseClient, roundId: string): Promise<string[]> {
  const dinnerIds = await potDinnerIds(admin, roundId)
  const users = await activeUserIds(admin)
  if (dinnerIds.length === 0) return []
  const unfinished: string[] = []
  for (const userId of users) {
    const { data: votes } = await admin
      .from('round_votes')
      .select('dinner_id')
      .eq('user_id', userId)
      .in('dinner_id', dinnerIds)
    const voted = (votes ?? []).map((row) => row.dinner_id)
    if (!hasFinishedVoting(dinnerIds, voted)) unfinished.push(userId)
  }
  return unfinished
}
