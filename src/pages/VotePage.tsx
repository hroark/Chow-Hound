import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ConfirmRemoveDinner } from '../components/ConfirmRemoveDinner.tsx'
import { useAuth } from '../auth/AuthProvider.tsx'
import { invokeFunction } from '../lib/supabase.ts'
import { loadCurrentRound, myVoteProgress, potDinners, type RoundBundle } from '../lib/round.ts'
import { formatChicago } from '../shared/chicago.ts'

export function VotePage() {
  const { profile } = useAuth()
  const [bundle, setBundle] = useState<RoundBundle | null>(null)
  const [error, setError] = useState('')
  const [removingId, setRemovingId] = useState<string | null>(null)

  async function load() {
    setBundle(await loadCurrentRound())
  }

  useEffect(() => { void load().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load voting.')) }, [profile?.id])

  async function vote(dinnerId: string, score: -1 | 1) {
    setError('')
    try {
      await invokeFunction('dinner-round', { action: 'vote', round_id: bundle?.round?.id, dinner_id: dinnerId, score })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that vote.')
    }
  }

  if (!bundle) return <p>{error || 'Loading…'}</p>
  if (!bundle.round || bundle.round.status !== 'voting') {
    return (
      <section className="stack">
        <h1>Vote</h1>
        <p>Voting is not open right now.</p>
        {bundle.round?.status === 'results' || bundle.round?.status === 'planning' || bundle.round?.status === 'published' ? <Link to="/results">See results</Link> : <Link to="/">Back to the round</Link>}
      </section>
    )
  }

  const progress = myVoteProgress(bundle, profile?.id)
  const mine = Object.fromEntries(bundle.votes.filter((vote) => vote.user_id === profile?.id).map((vote) => [vote.dinner_id, vote.score]))

  return (
    <section className="stack">
      <h1>Vote</h1>
      <p className="muted">Voting closes {formatChicago(bundle.round.vote_closes_at)} Central. You can vote in any order and change a vote until then.</p>
      <p>{progress.voted} of {progress.total} voted</p>
      {potDinners(bundle.dinners).map((dinner) => (
        <div className="card" key={dinner.id}>
          <h2>{dinner.display_name}</h2>
          <div className="score">
            <button type="button" className={mine[dinner.id] === 1 ? 'picked' : ''} onClick={() => void vote(dinner.id, 1)}>Thumbs up</button>
            <button type="button" className={mine[dinner.id] === -1 ? 'picked' : ''} onClick={() => void vote(dinner.id, -1)}>Thumbs down</button>
          </div>
          {removingId === dinner.id ? (
            <ConfirmRemoveDinner
              dinnerName={dinner.display_name}
              onConfirm={() => void invokeFunction('dinner-round', { action: 'remove_dinner', dinner_id: dinner.id }).then(() => {
                setRemovingId(null)
                return load()
              }).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not remove that dinner.'))}
              onCancel={() => setRemovingId(null)}
            />
          ) : dinner.suggested_by === profile?.id || profile?.is_admin ? (
            <button
              type="button"
              className="secondary"
              onClick={() => setRemovingId(dinner.id)}
            >
              Remove from the Pot
            </button>
          ) : null}
        </div>
      ))}
      {error ? <p className="error">{error}</p> : null}
    </section>
  )
}
