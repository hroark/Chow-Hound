import { useState } from 'react'
import { ConfirmRemoveDinner } from './ConfirmRemoveDinner.tsx'
import { DinnerName } from './DinnerName.tsx'
import { dishesForDinner, rankedResults, type RoundBundle } from '../lib/round.ts'

/** The closed Pot: the admin removes what they will not make, then shares what is left. */
export function RoundResults({
  bundle,
  voterCount,
  isAdmin,
  onOpenMeal,
  onAction,
}: {
  bundle: RoundBundle
  voterCount: number
  isAdmin: boolean
  onOpenMeal: (mealId: string) => void
  onAction: (action: string, body?: Record<string, unknown>) => Promise<boolean>
}) {
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [sharing, setSharing] = useState(false)
  const ranked = rankedResults(bundle, voterCount)

  return (
    <div className="card stack">
      <h2>{isAdmin ? 'Choose what to make' : 'Results'}</h2>
      {ranked.length === 0 ? (
        <p>Nothing is left in the Pot.{isAdmin ? ' Set a new end time below to reopen it, or clear the round.' : ''}</p>
      ) : (
        <p className="muted">
          {isAdmin ? 'Remove the meals you do not want to make. Share the list when it looks right.' : 'The admin is choosing what to make.'}
        </p>
      )}
      <div>
        {ranked.map((row) => {
          const dinner = bundle.dinners.find((item) => item.id === row.dinnerId)!
          return (
            <div className="meal" key={dinner.id}>
              <div>
                <DinnerName bundle={bundle} dinner={dinner} onOpenMeal={onOpenMeal} />
                <div className="muted">👍 {row.up} · 👎 {row.down} · {row.none} no vote</div>
                {isAdmin && dishesForDinner(bundle, dinner.id).length === 0 ? <div className="muted">New meal. Sharing the list saves it to the recipes.</div> : null}
              </div>
              {!isAdmin ? null : removingId === dinner.id ? (
                <ConfirmRemoveDinner
                  dinnerName={dinner.display_name}
                  onConfirm={() => void onAction('remove_dinner', { dinner_id: dinner.id }).then(() => setRemovingId((current) => (current === dinner.id ? null : current)))}
                  onCancel={() => setRemovingId(null)}
                />
              ) : (
                <button type="button" className="secondary" aria-label={`Remove ${dinner.display_name}`} onClick={() => setRemovingId(dinner.id)}>Remove</button>
              )}
            </div>
          )
        })}
      </div>
      {isAdmin && ranked.length > 0 ? (
        <button
          type="button"
          disabled={sharing}
          onClick={() => {
            setSharing(true)
            void onAction('publish').then(() => setSharing(false))
          }}
        >
          Share {ranked.length === 1 ? 'this meal' : `these ${ranked.length} meals`}
        </button>
      ) : null}
    </div>
  )
}
