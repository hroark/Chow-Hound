import { useState, type FormEvent } from 'react'
import { PotDinners } from './PotDinners.tsx'
import { invokeFunction } from '../lib/supabase.ts'
import type { RoundBundle } from '../lib/round.ts'

export function RoundSuggest({
  bundle,
  profileId,
  isCook,
  onOpenMeal,
  onReload,
  onError,
}: {
  bundle: RoundBundle
  profileId: string | undefined
  isCook: boolean
  onOpenMeal: (mealId: string) => void
  onReload: () => Promise<void>
  onError: (message: string) => void
}) {
  const [newName, setNewName] = useState('')

  async function addTypedDinner(event: FormEvent) {
    event.preventDefault()
    onError('')
    const typed = newName.trim()
    if (!typed) {
      onError('Type a new dish name.')
      return
    }
    try {
      await invokeFunction('dinner-round', {
        action: 'suggest',
        round_id: bundle.round?.id,
        meal_ids: [],
        new_names: [typed],
      })
      setNewName('')
      await onReload()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not add that dinner.')
    }
  }

  return (
    <>
      <PotDinners
        bundle={bundle}
        profileId={profileId}
        isCook={isCook}
        canVote
        onOpenMeal={onOpenMeal}
        onReload={onReload}
        onError={onError}
      />
      <form className="card stack" onSubmit={(event) => void addTypedDinner(event)}>
        <p className="muted">Add a recipe from the list below, or type a new dish name.</p>
        <label>New dish name
          <input value={newName} onChange={(e) => setNewName(e.target.value)} />
        </label>
        <button type="submit">Add to the Pot</button>
      </form>
    </>
  )
}
