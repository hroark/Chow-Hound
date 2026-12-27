import { useState } from 'react'
import { ConfirmClearPublishedMenu } from './ConfirmClearPublishedMenu.tsx'
import { MealSearch } from './MealSearch.tsx'
import { invokeFunction } from '../lib/supabase.ts'
import { formatPlanDay, type RoundBundle } from '../lib/round.ts'
import {
  canCookEditPublishedNight,
  nightChangeFromSelect,
  nightSelectValue,
  publishedNightLockLabel,
  type PublishedNightChange,
} from '../shared/menu.ts'
import type { Meal } from '../lib/types.ts'

export function PublishedMenuCook({
  bundle,
  today,
  onReload,
  onError,
}: {
  bundle: RoundBundle
  today: string
  onReload: () => Promise<void>
  onError: (message: string) => void
}) {
  const roundId = bundle.round?.id
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [picked, setPicked] = useState<Meal[]>([])
  const [newName, setNewName] = useState('')
  const [confirmingClear, setConfirmingClear] = useState(false)

  if (!roundId || !today) return null

  const futureNights = bundle.nights.filter((night) =>
    canCookEditPublishedNight({
      isCook: true,
      status: bundle.round?.status,
      plannedOn: night.planned_on,
      todayChicago: today,
    }),
  )

  function selectValue(plannedOn: string, kind: RoundBundle['nights'][number]['kind'], dinnerId: string | null): string {
    return drafts[plannedOn] ?? nightSelectValue(kind, dinnerId)
  }

  function pendingChanges(): PublishedNightChange[] {
    const changes: PublishedNightChange[] = []
    for (const night of futureNights) {
      const next = drafts[night.planned_on]
      if (next === undefined) continue
      const current = nightSelectValue(night.kind, night.dinner_id)
      if (next === current) continue
      const change = nightChangeFromSelect(night.planned_on, next)
      if (change) changes.push(change)
    }
    return changes
  }

  async function run(action: string, body: Record<string, unknown> = {}) {
    onError('')
    try {
      await invokeFunction('dinner-round', { action, round_id: roundId, ...body })
      await onReload()
      return true
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not update the published menu.')
      return false
    }
  }

  const changes = pendingChanges()

  return (
    <div className="card stack">
      <h2>Change this menu</h2>
      <p className="muted">Change one future night, or change several future nights, then republish. Only those nights change. Today and past nights stay locked.</p>
      {bundle.nights.map((night) => {
        const lockLabel = publishedNightLockLabel(night.planned_on, today)
        if (lockLabel) {
          return (
            <p className="muted" key={night.planned_on}>{formatPlanDay(night.planned_on)} · {lockLabel}</p>
          )
        }
        return (
          <label key={night.planned_on}>
            {formatPlanDay(night.planned_on)}
            <select
              value={selectValue(night.planned_on, night.kind, night.dinner_id)}
              onChange={(event) => setDrafts((current) => ({ ...current, [night.planned_on]: event.target.value }))}
            >
              <option value="">Choose</option>
              {bundle.dinners.map((dinner) => <option key={dinner.id} value={dinner.id}>{dinner.display_name}</option>)}
              <option value="leftovers">Leftovers</option>
              <option value="eating_out">Eating out</option>
              <option value="no_plan">No plan</option>
            </select>
          </label>
        )
      })}
      {futureNights.length === 0 ? <p className="muted">No future night is left to change. You can still clear the whole menu.</p> : (
        <>
          <div className="stack">
            <h3>Add a dinner that was not on this menu</h3>
            <MealSearch
              picked={picked.map((meal) => meal.id)}
              onToggle={(meal, checked) => setPicked((current) => checked ? [...current.filter((item) => item.id !== meal.id), meal] : current.filter((item) => item.id !== meal.id))}
            />
            {picked.length > 0 ? <p>Picked: {picked.map((meal) => meal.name).join(', ')}</p> : null}
            <label>New dish name
              <input value={newName} onChange={(event) => setNewName(event.target.value)} />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() => void run('add_published_dinner', {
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
          <button
            type="button"
            disabled={changes.length === 0}
            onClick={() => void run('republish_menu', { nights: changes }).then((ok) => {
              if (ok) setDrafts({})
            })}
          >
            Republish menu
          </button>
        </>
      )}
      <div className="danger-zone stack">
        <h3>Clear this menu</h3>
        <p>This removes the whole published menu from Home. Members will stop seeing it.</p>
        {confirmingClear ? (
          <ConfirmClearPublishedMenu
            onConfirm={() => void run('clear_published_menu').then((ok) => {
              if (ok) setConfirmingClear(false)
            })}
            onCancel={() => setConfirmingClear(false)}
          />
        ) : (
          <button type="button" className="warning" onClick={() => setConfirmingClear(true)}>Clear menu</button>
        )}
      </div>
    </div>
  )
}
