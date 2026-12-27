import { useState } from 'react'
import { ConfirmRemoveDinner } from './ConfirmRemoveDinner.tsx'
import { invokeFunction } from '../lib/supabase.ts'
import { dishesForDinner, myVoteProgress, potDinners, type RoundBundle } from '../lib/round.ts'

export function PotDinners({
  bundle,
  profileId,
  isCook,
  canVote,
  onOpenMeal,
  onReload,
  onError,
}: {
  bundle: RoundBundle
  profileId: string | undefined
  isCook: boolean
  canVote: boolean
  onOpenMeal: (mealId: string) => void
  onReload: () => Promise<void>
  onError: (message: string) => void
}) {
  const [removingId, setRemovingId] = useState<string | null>(null)
  const dinners = potDinners(bundle.dinners)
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

  async function removeDinner(dinnerId: string) {
    onError('')
    try {
      await invokeFunction('dinner-round', { action: 'remove_dinner', dinner_id: dinnerId })
      setRemovingId(null)
      await onReload()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not remove that dinner.')
    }
  }

  return (
    <div className="card">
      <h2>The Pot</h2>
      {canVote ? <p className="muted">You can give a thumbs up or thumbs down and change it until voting closes.</p> : null}
      {canVote ? <p>{progress.voted} of {progress.total} voted</p> : null}
      {dinners.length === 0 ? <p>No dinners yet.</p> : null}
      {dinners.map((dinner) => {
        const dishes = dishesForDinner(bundle, dinner.id)
        return (
          <div className="meal" key={dinner.id}>
            <div className="stack">
              <strong>
                {dishes.length === 0 ? dinner.display_name : dishes.map((dish, index) => (
                  <span key={dish.meal_id}>
                    {index > 0 ? ' + ' : null}
                    <button type="button" className="linkish" onClick={() => onOpenMeal(dish.meal_id)}>{dish.dish_name}</button>
                  </span>
                ))}
              </strong>
              {canVote ? (
                <div className="score">
                  <button type="button" className={mine[dinner.id] === 1 ? 'picked' : ''} onClick={() => void vote(dinner.id, 1)}>Thumbs up</button>
                  <button type="button" className={mine[dinner.id] === -1 ? 'picked' : ''} onClick={() => void vote(dinner.id, -1)}>Thumbs down</button>
                </div>
              ) : null}
            </div>
            {removingId === dinner.id ? (
              <ConfirmRemoveDinner
                dinnerName={dinner.display_name}
                onConfirm={() => void removeDinner(dinner.id)}
                onCancel={() => setRemovingId(null)}
              />
            ) : dinner.suggested_by === profileId || isCook ? (
              <button type="button" className="secondary" onClick={() => setRemovingId(dinner.id)}>Remove</button>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
