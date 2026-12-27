import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { getSupabase, invokeFunction } from '../lib/supabase.ts'
import { loadCurrentRound, potDinners, type RoundBundle } from '../lib/round.ts'
import type { Meal } from '../lib/types.ts'

export function SuggestPage() {
  const [bundle, setBundle] = useState<RoundBundle | null>(null)
  const [meals, setMeals] = useState<Meal[]>([])
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [newName, setNewName] = useState('')
  const [newNames, setNewNames] = useState<string[]>([])
  const [error, setError] = useState('')

  async function load() {
    const [next, mealRes] = await Promise.all([
      loadCurrentRound(),
      getSupabase().from('meals').select('*').eq('is_archived', false).order('name'),
    ])
    setBundle(next)
    setMeals((mealRes.data ?? []) as Meal[])
  }

  useEffect(() => { void load().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load suggestions.')) }, [])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return meals.filter((meal) => !needle || meal.name.toLowerCase().includes(needle)).slice(0, 40)
  }, [meals, query])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    try {
      await invokeFunction('dinner-round', {
        action: 'suggest',
        round_id: bundle?.round?.id,
        meal_ids: picked,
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
        {potDinners(bundle.dinners).map((dinner) => <p key={dinner.id}>{dinner.display_name}</p>)}
      </div>
      <form className="card stack" onSubmit={(event) => void submit(event)}>
        <label>Search recipes
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Meal name" />
        </label>
        {visible.map((meal) => (
          <label className="row" key={meal.id}>
            <input
              type="checkbox"
              checked={picked.includes(meal.id)}
              onChange={(e) => setPicked((current) => e.target.checked ? [...current, meal.id] : current.filter((id) => id !== meal.id))}
            />
            {meal.name}
          </label>
        ))}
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
