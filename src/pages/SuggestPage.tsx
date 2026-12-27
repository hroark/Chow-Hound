import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ConfirmRemoveDinner } from '../components/ConfirmRemoveDinner.tsx'
import { MealSearch } from '../components/MealSearch.tsx'
import { useAuth } from '../auth/AuthProvider.tsx'
import { invokeFunction } from '../lib/supabase.ts'
import { loadCurrentRound, potDinners, type RoundBundle } from '../lib/round.ts'
import type { Meal } from '../lib/types.ts'

export function SuggestPage() {
  const { profile } = useAuth()
  const [bundle, setBundle] = useState<RoundBundle | null>(null)
  const [picked, setPicked] = useState<Meal[]>([])
  const [newName, setNewName] = useState('')
  const [newNames, setNewNames] = useState<string[]>([])
  const [error, setError] = useState('')
  const [removingId, setRemovingId] = useState<string | null>(null)

  async function load() {
    setBundle(await loadCurrentRound())
  }

  useEffect(() => { void load().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load suggestions.')) }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    try {
      await invokeFunction('dinner-round', {
        action: 'suggest',
        round_id: bundle?.round?.id,
        meal_ids: picked.map((meal) => meal.id),
        new_names: newNames,
      })
      setPicked([])
      setNewNames([])
      setNewName('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add that dinner.')
    }
  }

  async function removeDinner(dinnerId: string) {
    setError('')
    try {
      await invokeFunction('dinner-round', { action: 'remove_dinner', dinner_id: dinnerId })
      setRemovingId(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove that dinner.')
    }
  }

  if (!bundle) return <p>{error || 'Loading…'}</p>
  if (!bundle.round || bundle.round.status !== 'suggesting') {
    return (
      <section className="stack">
        <h1>Suggest a dinner</h1>
        <p>Suggestions are not open right now.</p>
        <Link to="/">Back to the round</Link>
      </section>
    )
  }

  return (
    <section className="stack">
      <h1>Suggest a dinner</h1>
      <p className="muted">Add one or more dishes from the recipe library, or type a new dish name.</p>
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
            ) : dinner.suggested_by === profile?.id || profile?.is_admin ? (
              <button type="button" className="secondary" onClick={() => setRemovingId(dinner.id)}>Remove</button>
            ) : null}
          </div>
        ))}
      </div>
      <form className="card stack" onSubmit={(event) => void submit(event)}>
        <MealSearch
          picked={picked.map((meal) => meal.id)}
          onToggle={(meal, checked) => setPicked((current) => checked ? [...current.filter((item) => item.id !== meal.id), meal] : current.filter((item) => item.id !== meal.id))}
        />
        {picked.length > 0 ? <p>Picked: {picked.map((meal) => meal.name).join(', ')}</p> : null}
        <label>New dish name
          <input value={newName} onChange={(e) => setNewName(e.target.value)} />
        </label>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            const name = newName.trim()
            if (!name) return
            setNewNames((current) => current.includes(name) ? current : [...current, name])
            setNewName('')
          }}
        >
          Add this dish
        </button>
        {newNames.map((name) => <p key={name}>{name}</p>)}
        <button type="submit">Add dinner to the Pot</button>
      </form>
      {error ? <p className="error">{error}</p> : null}
    </section>
  )
}
