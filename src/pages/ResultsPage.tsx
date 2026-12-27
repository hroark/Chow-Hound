import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getSupabase } from '../lib/supabase.ts'
import { loadCurrentRound, rankedResults, type RoundBundle } from '../lib/round.ts'

export function ResultsPage() {
  const [bundle, setBundle] = useState<RoundBundle | null>(null)
  const [voterCount, setVoterCount] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    void Promise.all([
      loadCurrentRound(),
      getSupabase().from('profiles').select('id', { count: 'exact', head: true }).eq('is_active', true),
    ]).then(([next, people]) => {
      setBundle(next)
      setVoterCount(people.count ?? 0)
    }).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load results.'))
  }, [])

  if (!bundle) return <p>{error || 'Loading…'}</p>
  const status = bundle.round?.status
  if (!bundle.round || (status !== 'results' && status !== 'planning' && status !== 'published')) {
    return (
      <section className="stack">
        <h1>Results</h1>
        <p>Scores stay hidden until voting closes.</p>
        <Link to="/">Back to the round</Link>
      </section>
    )
  }

  const ranked = rankedResults(bundle, voterCount)
  return (
    <section className="stack">
      <h1>Results</h1>
      {ranked.length === 0 ? <p>No dinners were suggested in this round.</p> : null}
      {ranked.map((row, index) => (
        <div className="card" key={row.dinnerId}>
          <h2>{index + 1}. {row.displayName}</h2>
          <p>Score {row.score}</p>
          <p className="muted">{row.up} up · {row.down} down · {row.none} no vote</p>
        </div>
      ))}
      {error ? <p className="error">{error}</p> : null}
    </section>
  )
}
