import { useEffect, useState } from 'react'
import { getSupabase, invokeFunction } from '../lib/supabase.ts'
import { formatChicago } from '../shared/chicago.ts'
import type { Meal, VoteCandidate, VoteSession } from '../lib/types.ts'
import { useAuth } from '../auth/AuthProvider.tsx'

type Progress = { user_id: string; display_name: string; finished: boolean }

export function VotePage() {
  const { profile } = useAuth()
  const [session, setSession] = useState<VoteSession | null>(null)
  const [candidates, setCandidates] = useState<(VoteCandidate & { meal?: Meal })[]>([])
  const [scores, setScores] = useState<Record<string, 0 | 1 | 2>>({})
  const [totals, setTotals] = useState<Record<string, number>>({})
  const [progress, setProgress] = useState<Progress[]>([])
  const [error, setError] = useState('')

  async function load() {
    const supabase = getSupabase()
    const { data: open } = await supabase.from('vote_sessions').select('*').eq('status', 'open').maybeSingle()
    const current = (open as VoteSession | null) ?? ((await supabase.from('vote_sessions').select('*').eq('status', 'closed').order('closed_at', { ascending: false }).limit(1).maybeSingle()).data as VoteSession | null)
    setSession(current)
    if (!current) return
    const { data: rows } = await supabase.from('vote_candidates').select('*').eq('session_id', current.id).order('sort_order')
    const candidateRows = (rows ?? []) as VoteCandidate[]
    const mealIds = candidateRows.map((row) => row.meal_id)
    const { data: meals } = await supabase.from('meals').select('*').in('id', mealIds)
    setCandidates(candidateRows.map((row) => ({ ...row, meal: (meals as Meal[] | null)?.find((meal) => meal.id === row.meal_id) })))
    const { data: voteRows } = await supabase.from('votes').select('candidate_id, user_id, score').in('candidate_id', candidateRows.map((row) => row.id))
    const mine: Record<string, 0 | 1 | 2> = {}
    const nextTotals: Record<string, number> = {}
    for (const vote of voteRows ?? []) {
      if (vote.user_id === profile?.id) mine[vote.candidate_id] = vote.score as 0 | 1 | 2
      nextTotals[vote.candidate_id] = (nextTotals[vote.candidate_id] ?? 0) + Number(vote.score)
    }
    setScores(mine)
    setTotals(nextTotals)
    const { data: progressRows } = await supabase.rpc('vote_progress', { p_session_id: current.id })
    setProgress((progressRows ?? []) as Progress[])
  }

  useEffect(() => { void load() }, [profile?.id])

  async function setScore(candidateId: string, score: 0 | 1 | 2) {
    if (!session || session.status !== 'open' || !profile) return
    const supabase = getSupabase()
    const { error: upsertError } = await supabase.from('votes').upsert({
      candidate_id: candidateId,
      user_id: profile.id,
      score,
      updated_at: new Date().toISOString(),
    })
    if (upsertError) {
      setError(upsertError.message)
      return
    }
    await invokeFunction('vote-admin', { action: 'after_vote' })
    await load()
  }

  if (!session) return <section><h1>Vote</h1><p>No meal vote is open right now.</p></section>

  return (
    <section className="stack">
      <h1>{session.status === 'open' ? 'Vote' : 'Results'}</h1>
      <p className="muted">Opens {formatChicago(session.opens_at)} · Closes {formatChicago(session.closes_at)} Central</p>
      {session.status === 'open' ? (
        <div className="card">
          <h2>Who has finished</h2>
          {progress.map((row) => <p key={row.user_id}>{row.display_name}: {row.finished ? 'finished' : 'still voting'}</p>)}
        </div>
      ) : null}
      {candidates.map((candidate) => (
        <div className="card" key={candidate.id}>
          <h2>{candidate.meal?.name ?? 'Meal'} {candidate.is_winner ? '· Winner' : ''}</h2>
          {session.status === 'open' ? (
            <div className="score">
              {([[2, 'Yes'], [1, 'Maybe'], [0, 'No']] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={scores[candidate.id] === value ? 'picked' : ''}
                  onClick={() => void setScore(candidate.id, value)}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <p>Score {totals[candidate.id] ?? 0}</p>
          )}
        </div>
      ))}
      {session.status === 'closed' && session.used_random_tie_break ? <p>A random tie-break chose among meals with the same score.</p> : null}
      {session.status === 'closed' && candidates.every((candidate) => !candidate.is_winner) ? <p>This vote ended with no winners.</p> : null}
      {error ? <p className="error">{error}</p> : null}
    </section>
  )
}
