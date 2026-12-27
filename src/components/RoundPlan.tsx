import { useState } from 'react'
import { MealSearch } from './MealSearch.tsx'
import { invokeFunction } from '../lib/supabase.ts'
import { rankedResults, type RoundBundle } from '../lib/round.ts'
import type { Meal, NightKind } from '../lib/types.ts'

export function RoundPlan({
  bundle,
  voterCount,
  isCook,
  onReload,
  onError,
}: {
  bundle: RoundBundle
  voterCount: number
  isCook: boolean
  onReload: () => Promise<void>
  onError: (message: string) => void
}) {
  const [picked, setPicked] = useState<Meal[]>([])
  const [newName, setNewName] = useState('')
  const ranked = rankedResults(bundle, voterCount)

  async function run(action: string, body: Record<string, unknown> = {}) {
    onError('')
    try {
      await invokeFunction('dinner-round', { action, round_id: bundle.round?.id, ...body })
      await onReload()
      return true
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not update the plan.')
      return false
    }
  }

  async function saveNight(plannedOn: string, value: string) {
    if (value === 'leftovers' || value === 'eating_out' || value === 'no_plan') {
      await run('save_night', { planned_on: plannedOn, kind: value as NightKind })
      return
    }
    if (value) await run('save_night', { planned_on: plannedOn, kind: 'dinner', dinner_id: value })
  }

  return (
    <>
      {bundle.round?.status === 'empty' ? <p>Nothing was suggested. The cook can extend the deadline or plan the menu here.</p> : null}
      {ranked.length === 0 && bundle.round?.status !== 'empty' ? <p>No dinners were suggested in this round.</p> : ranked.map((row, index) => (
        <div className="card" key={row.dinnerId}>
          <h2>{index + 1}. {row.displayName}</h2>
          <p>Score {row.score}</p>
          <p className="muted">{row.up} up · {row.down} down · {row.none} no vote</p>
        </div>
      ))}
      {!isCook ? <p>The cook is planning the menu.</p> : (
        <>
          <p className="muted">Assign one dinner, Leftovers, Eating out, or No plan to each night. The same dinner can fill more than one night.</p>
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
        </>
      )}
    </>
  )
}
