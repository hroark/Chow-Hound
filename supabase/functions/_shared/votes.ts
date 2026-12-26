import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.112.4'
import { completeBallots, scoreVote, shouldCloseSession, type Ballot, type Score } from '../../../src/shared/vote.ts'
import { notifyUsers } from './notify.ts'

export async function closeSession(admin: SupabaseClient, sessionId: string) {
  const { data: session, error } = await admin.from('vote_sessions').select('*').eq('id', sessionId).single()
  if (error || !session) throw new Error('Vote session not found.')
  if (session.status !== 'open') return session

  const { data: candidates } = await admin
    .from('vote_candidates')
    .select('id, meal_id')
    .eq('session_id', sessionId)
    .order('sort_order')
  const candidateIds = (candidates ?? []).map((row) => row.id)
  const { data: votes } = await admin.from('votes').select('candidate_id, user_id, score').in('candidate_id', candidateIds)
  const { data: profiles } = await admin.from('profiles').select('id').eq('is_active', true)

  const byUser = new Map<string, Ballot>()
  for (const profile of profiles ?? []) {
    byUser.set(profile.id, { userId: profile.id, scores: {} })
  }
  for (const vote of votes ?? []) {
    const ballot = byUser.get(vote.user_id) ?? { userId: vote.user_id, scores: {} }
    ballot.scores[vote.candidate_id] = vote.score as Score
    byUser.set(vote.user_id, ballot)
  }

  const scored = scoreVote({
    candidateIds,
    winnerCount: session.winner_count,
    ballots: [...byUser.values()],
  })

  await admin.from('vote_candidates').update({ is_winner: false }).eq('session_id', sessionId)
  if (scored.winners.length > 0) {
    await admin.from('vote_candidates').update({ is_winner: true }).in('id', scored.winners)
  }
  const { data: closed } = await admin
    .from('vote_sessions')
    .update({
      status: 'closed',
      closed_at: new Date().toISOString(),
      used_random_tie_break: scored.usedRandomTieBreak,
    })
    .eq('id', sessionId)
    .select('*')
    .single()

  const activeIds = (profiles ?? []).map((profile) => profile.id)
  await notifyUsers(admin, {
    userIds: activeIds,
    sessionId,
    kind: 'vote_results',
    title: 'Chow Hound results',
    body: scored.winners.length === 0 ? 'The vote ended with no winners.' : 'Vote results are in.',
    url: '/vote',
  })
  return closed
}

export async function maybeCloseIfComplete(admin: SupabaseClient, sessionId: string) {
  const { data: session } = await admin.from('vote_sessions').select('*').eq('id', sessionId).maybeSingle()
  if (!session || session.status !== 'open') return
  const { data: candidates } = await admin.from('vote_candidates').select('id').eq('session_id', sessionId)
  const candidateIds = (candidates ?? []).map((row) => row.id)
  const { data: profiles } = await admin.from('profiles').select('id').eq('is_active', true)
  const { data: votes } = await admin
    .from('votes')
    .select('candidate_id, user_id, score')
    .in('candidate_id', candidateIds)

  const ballots: Ballot[] = (profiles ?? []).map((profile) => {
    const scores: Record<string, Score | undefined> = {}
    for (const vote of votes ?? []) {
      if (vote.user_id === profile.id) scores[vote.candidate_id] = vote.score as Score
    }
    return { userId: profile.id, scores }
  })
  const completeUserIds = completeBallots(candidateIds, ballots).map((ballot) => ballot.userId)
  if (
    shouldCloseSession({
      now: new Date(),
      closesAt: new Date(session.closes_at),
      activeUserIds: (profiles ?? []).map((profile) => profile.id),
      completeUserIds,
    })
  ) {
    await closeSession(admin, sessionId)
  }
}
