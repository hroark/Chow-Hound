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

export async function closeSuggestions(admin: SupabaseClient, roundId: string): Promise<DinnerRound> {
  const { data: round, error } = await admin.from('dinner_rounds').select('*').eq('id', roundId).single()
  if (error || !round) throw new Error('Round not found.')
  if (round.status !== 'suggesting') return round as DinnerRound

  const dinnerIds = await potDinnerIds(admin, roundId)
  const now = new Date().toISOString()
  if (dinnerIds.length === 0) {
    const { data: empty } = await admin
      .from('dinner_rounds')
      .update({ status: 'empty', suggestions_closed_at: now })
      .eq('id', roundId)
      .select('*')
      .single()
    return empty as DinnerRound
  }

  const { data: voting } = await admin
    .from('dinner_rounds')
    .update({
      status: 'voting',
      suggestions_closed_at: now,
      voting_opened_at: now,
    })
    .eq('id', roundId)
    .select('*')
    .single()

  await notifyUsers(admin, {
    userIds: await activeUserIds(admin),
    roundId,
    kind: 'vote_open',
    title: 'Voting is open',
    body: 'Vote thumbs up or thumbs down on each dinner.',
    url: '/vote',
  })
  return voting as DinnerRound
}

export async function closeVoting(admin: SupabaseClient, roundId: string): Promise<DinnerRound> {
  const { data: round, error } = await admin.from('dinner_rounds').select('*').eq('id', roundId).single()
  if (error || !round) throw new Error('Round not found.')
  if (round.status !== 'voting') return round as DinnerRound

  const { data: closed } = await admin
    .from('dinner_rounds')
    .update({ status: 'results' })
    .eq('id', roundId)
    .select('*')
    .single()

  await notifyUsers(admin, {
    userIds: await activeUserIds(admin),
    roundId,
    kind: 'vote_results',
    title: 'Results are ready',
    body: 'See the ranked dinner scores.',
    url: '/results',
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
