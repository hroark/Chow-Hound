import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { MealSearch } from '../components/MealSearch.tsx'
import { useAuth } from '../auth/AuthProvider.tsx'
import { getSupabase, invokeFunction } from '../lib/supabase.ts'
import { loadCurrentRound, rankedResults, type RoundBundle } from '../lib/round.ts'
import type { Meal, NightKind } from '../lib/types.ts'

export function PlanPage() {
  const { profile } = useAuth()
  const [bundle, setBundle] = useState<RoundBundle | null>(null)
  const [voterCount, setVoterCount] = useState(0)
  const [picked, setPicked] = useState<Meal[]>([])
  const [newName, setNewName] = useState('')
  const [error, setError] = useState('')

  async function load() {
    const [next, people] = await Promise.all([
      loadCurrentRound(),
      getSupabase().from('profiles').select('id', { count: 'exact', head: true }).eq('is_active', true),
    ])
    setBundle(next)
    setVoterCount(people.count ?? 0)
  }

  useEffect(() => { void load().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load planning.')) }, [])

  async function run(action: string, body: Record<string, unknown> = {}) {
    setError('')
    try {
      await invokeFunction('dinner-round', { action, round_id: bundle?.round?.id, ...body })
      await load()
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the plan.')
      return false
    }
  }

  if (!profile?.is_admin) return <p>The cook plans the menu.</p>
  if (!bundle) return <p>{error || 'Loading…'}</p>
  if (!bundle.round || bundle.round.status !== 'planning') {
    return (
      <section className="stack">
        <h1>Plan the menu</h1>
        <p>Planning is not open right now.</p>
        <Link to="/">Back to the round</Link>
      </section>
    )
  }

  const ranked = rankedResults(bundle, voterCount)

  async function saveNight(plannedOn: string, value: string) {
    if (value === 'leftovers' || value === 'eating_out' || value === 'no_plan') {
      await run('save_night', { planned_on: plannedOn, kind: value as NightKind })
      return
    }
    if (value) await run('save_night', { planned_on: plannedOn, kind: 'dinner', dinner_id: value })
  }

  return (
    <section className="stack">
      <h1>Plan the menu</h1>
      <p className="muted">Assign one dinner, Leftovers, Eating out, or No plan to each night. The same dinner can fill more than one night.</p>
      {ranked.length > 0 ? (
        <div className="card">
          <h2>Ranked scores</h2>
          {ranked.map((row) => <p key={row.dinnerId}>{row.displayName}: {row.score} ({row.up} up, {row.down} down, {row.none} no vote)</p>)}
        </div>
      ) : <p>No dinners were suggested. Add one below, or mark a night Leftovers, Eating out, or No plan.</p>}

      {bundle.nights.map((night) => (
        <label className="card" key={night.planned_on}>
          {night.planned_on}
          <select
            value={night.kind === 'dinner' ? night.dinner_id ?? '' : night.kind ?? ''}
            onChange={(e) => void saveNight(night.planned_on, e.target.value)}
          >
            <option value="">Choose</option>
            {bundle.dinners.map((dinner) => <option key={dinner.id} value={dinner.id}>{dinner.display_name}</option>)}
            <option value="leftovers">Leftovers</option>
            <option value="eating_out">Eating out</option>
            <option value="no_plan">No plan</option>
          </select>
        </label>
      ))}

      <div className="card stack">
        <h2>Add a dinner that was not suggested</h2>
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
          onClick={() => void run('add_plan_dinner', {
            meal_ids: picked.map((meal) => meal.id),
            new_names: newName.trim() ? [newName.trim()] : [],
          }).then((ok) => {
            if (!ok) return
            setPicked([])
            setNewName('')
          })}
        >
          Add dinner
        </button>
      </div>

      <button type="button" onClick={() => void run('publish')}>Publish menu</button>
      {error ? <p className="error">{error}</p> : null}
    </section>
  )
}
