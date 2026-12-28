import { useState, type FormEvent } from 'react'
import { ConfirmRemoveDinner } from './ConfirmRemoveDinner.tsx'
import { DinnerName } from './DinnerName.tsx'
import { myVoteProgress, type RoundBundle } from '../lib/round.ts'

/** The open Pot: everyone, including the admin, adds meals and votes at the same time. */
export function PotDinners({
  bundle,
  profileId,
  isAdmin,
  onOpenMeal,
  onAction,
}: {
  bundle: RoundBundle
  profileId: string | undefined
  isAdmin: boolean
  onOpenMeal: (mealId: string) => void
  onAction: (action: string, body?: Record<string, unknown>) => Promise<boolean>
}) {
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [newName, setNewName] = useState('')
  const progress = myVoteProgress(bundle, profileId)
  const mine = new Map(bundle.votes.filter((vote) => vote.user_id === profileId).map((vote) => [vote.dinner_id, vote.score]))

  async function vote(dinnerId: string, score: -1 | 1) {
    setSavingId(dinnerId)
    await onAction('vote', { dinner_id: dinnerId, score })
    setSavingId(null)
  }

  async function addTyped(event: FormEvent) {
    event.preventDefault()
    if (await onAction('suggest', { new_names: [newName.trim()] })) setNewName('')
  }

  return (
    <div className="card">
      <h2>The Pot</h2>
      {bundle.dinners.length === 0 ? (
        <p>Nothing in the Pot yet. Tap Add next to a recipe below.</p>
      ) : (
        <p className="muted">You voted on {progress.voted} of {progress.total}. You can change a vote until the Pot closes.</p>
      )}
      {bundle.dinners.map((dinner) => (
        <div className="meal" key={dinner.id}>
          <div className="stack">
            <DinnerName bundle={bundle} dinner={dinner} onOpenMeal={onOpenMeal} />
            <div className="score" role="group" aria-label={`Vote on ${dinner.display_name}`}>
              {([1, -1] as const).map((score) => (
                <button
                  type="button"
                  key={score}
                  className={mine.get(dinner.id) === score ? 'picked' : ''}
                  aria-pressed={mine.get(dinner.id) === score}
                  disabled={savingId === dinner.id}
                  onClick={() => void vote(dinner.id, score)}
                >
                  {score === 1 ? '👍 Yes' : '👎 No'}
                </button>
              ))}
            </div>
          </div>
          {removingId === dinner.id ? (
            <ConfirmRemoveDinner
              dinnerName={dinner.display_name}
              onConfirm={() => void onAction('remove_dinner', { dinner_id: dinner.id }).then(() => setRemovingId(null))}
              onCancel={() => setRemovingId(null)}
            />
          ) : dinner.suggested_by === profileId || isAdmin ? (
            <button type="button" className="secondary" aria-label={`Remove ${dinner.display_name}`} onClick={() => setRemovingId(dinner.id)}>Remove</button>
          ) : null}
        </div>
      ))}
      <form className="stack add-typed" onSubmit={(event) => void addTyped(event)}>
        <label>Not in the recipes? Type a meal name
          <input value={newName} onChange={(event) => setNewName(event.target.value)} />
        </label>
        <button type="submit" className="secondary" disabled={!newName.trim()}>Add to the Pot</button>
      </form>
    </div>
  )
}
