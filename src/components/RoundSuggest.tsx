import { useState, type FormEvent } from 'react'
import { ConfirmRemoveDinner } from './ConfirmRemoveDinner.tsx'
import { MealSearch } from './MealSearch.tsx'
import { invokeFunction } from '../lib/supabase.ts'
import { potDinners, type RoundBundle } from '../lib/round.ts'
import type { Meal } from '../lib/types.ts'

export function RoundSuggest({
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
  const [picked, setPicked] = useState<Meal[]>([])
  const [newName, setNewName] = useState('')
  const [removingId, setRemovingId] = useState<string | null>(null)

  async function addDinner(event: FormEvent) {
    event.preventDefault()
    onError('')
    const typed = newName.trim()
    try {
      await invokeFunction('dinner-round', {
        action: 'suggest',
        round_id: bundle.round?.id,
        meal_ids: picked.map((meal) => meal.id),
        new_names: typed ? [typed] : [],
      })
      setPicked([])
      setNewName('')
      await onReload()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not add that dinner.')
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
    <>
      <div className="card">
        <h2>The Pot</h2>
        {potDinners(bundle.dinners).length === 0 ? <p>No dinners yet.</p> : null}
        {potDinners(bundle.dinners).map((dinner) => (
          <div className="meal" key={dinner.id}>
            <strong>{dinner.display_name}</strong>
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
        ))}
      </div>
      <form className="card stack" onSubmit={(event) => void addDinner(event)}>
        <p className="muted">Search the recipe library, or type a new dish and add it with one button.</p>
        <MealSearch
          picked={picked.map((meal) => meal.id)}
          onToggle={(meal, checked) => setPicked((current) => checked ? [...current.filter((item) => item.id !== meal.id), meal] : current.filter((item) => item.id !== meal.id))}
        />
        {picked.length > 0 ? <p>Picked: {picked.map((meal) => meal.name).join(', ')}</p> : null}
        <label>New dish name
          <input value={newName} onChange={(e) => setNewName(e.target.value)} />
        </label>
        <button type="submit">Add to the Pot</button>
      </form>
    </>
  )
}
