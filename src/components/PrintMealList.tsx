import { useState } from 'react'
import { createPortal } from 'react-dom'
import { LIST_TITLE, printsThroughShareSheet, shareMealList } from '../lib/print.ts'
import { formatChicagoDate } from '../shared/chicago.ts'
import type { ChosenMeal } from '../lib/round.ts'

/**
 * Print button plus the page it prints. The page sits outside the app shell, hidden on screen,
 * and index.css prints it in place of the app. The device's print window picks the printer.
 */
export function PrintMealList({
  meals,
  sharedAt,
  onError,
}: {
  meals: ChosenMeal[]
  sharedAt: string | null
  onError: (message: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const viaShareSheet = printsThroughShareSheet()

  async function print() {
    if (!viaShareSheet) {
      window.print()
      return
    }
    onError('')
    setBusy(true)
    try {
      await shareMealList(meals, sharedAt)
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not print the list.')
    }
    setBusy(false)
  }

  return (
    <>
      <button type="button" disabled={busy} onClick={() => void print()}>Print list</button>
      {viaShareSheet ? <p className="muted">Choose Print in the window that opens, then pick the printer.</p> : null}
      {createPortal(
        <div className="print-sheet">
          <h1>{LIST_TITLE}</h1>
          {sharedAt ? <p>Chosen {formatChicagoDate(sharedAt)}</p> : null}
          <ul>
            {meals.map((meal) => (
              <li key={`${meal.dinnerId}-${meal.mealId}`}>
                <strong>{meal.name}</strong>
                {meal.note ? <div>{meal.note}</div> : null}
              </li>
            ))}
          </ul>
        </div>,
        document.body,
      )}
    </>
  )
}
