import { useState } from 'react'
import { ConfirmRemoveDinner } from './ConfirmRemoveDinner.tsx'
import { invokeFunction } from '../lib/supabase.ts'
import { myVoteProgress, potDinners, type RoundBundle } from '../lib/round.ts'

export function RoundVote({
  bundle,
  profileId,
  isCook,
  onReload,
  onError,
}: {
  bundle: RoundBundle
  profileId: string | undefined
  isCook: boolean
  onReload: () => Promise<void>
  onError: (message: string) => void
}) {
  const [removingId, setRemovingId] = useState<string | null>(null)
  const progress = myVoteProgress(bundle, profileId)
  const mine = Object.fromEntries(bundle.votes.filter((vote) => vote.user_id === profileId).map((vote) => [vote.dinner_id, vote.score]))

  async function vote(dinnerId: string, score: -1 | 1) {
    onError('')
    try {
      await invokeFunction('dinner-round', { action: 'vote', round_id: bundle.round?.id, dinner_id: dinnerId, score })
      await onReload()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not save that vote.')
    }
  }

  return (
    <>
      <p className="muted">You can vote in any order and change a vote until voting closes.</p>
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
                return onReload()
              }).catch((err: unknown) => onError(err instanceof Error ? err.message : 'Could not remove that dinner.'))}
              onCancel={() => setRemovingId(null)}
            />
          ) : dinner.suggested_by === profileId || isCook ? (
            <button type="button" className="secondary" onClick={() => setRemovingId(dinner.id)}>Remove from the Pot</button>
          ) : null}
        </div>
      ))}
    </>
  )
}
