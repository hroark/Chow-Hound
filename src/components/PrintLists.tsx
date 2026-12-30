import { useEffect, useMemo, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { ingredientSheet, mealSheet, printsThroughShareSheet, shareSheet, type MealIngredients, type PrintSheet } from '../lib/print.ts'
import { getSupabase } from '../lib/supabase.ts'
import type { ChosenMeal } from '../lib/round.ts'

/**
 * Print buttons plus the page they print. The page sits outside the app shell, hidden on screen,
 * and index.css prints it in place of the app. The device's print window picks the printer.
 */
export function PrintLists({
  meals,
  sharedAt,
  onError,
}: {
  meals: ChosenMeal[]
  sharedAt: string | null
  onError: (message: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [details, setDetails] = useState<MealIngredients[] | null>(null)
  const [showing, setShowing] = useState<'meals' | 'ingredients'>('meals')
  const viaShareSheet = printsThroughShareSheet()
  const mealIds = meals.map((meal) => meal.mealId).join(',')

  // Loaded ahead of the tap, because iPhones only open the share window straight after one.
  useEffect(() => {
    let cancelled = false
    setDetails(null)
    void getSupabase().from('meals').select('id, ingredients').in('id', mealIds.split(',')).then(({ data, error }) => {
      if (cancelled) return
      if (error) onError(`Could not load the ingredients. ${error.message}`)
      else setDetails(data as MealIngredients[])
    })
    return () => {
      cancelled = true
    }
  }, [mealIds, onError])

  const mealPage = mealSheet(meals, sharedAt)
  const ingredientPage = useMemo(
    () => (details ? ingredientSheet(meals, details) : null),
    [meals, details],
  )
  const sheet = showing === 'ingredients' && ingredientPage ? ingredientPage : mealPage

  async function print(which: 'meals' | 'ingredients', page: PrintSheet) {
    if (!viaShareSheet) {
      // The page has to be on the document before the print window reads it.
      flushSync(() => setShowing(which))
      window.print()
      return
    }
    onError('')
    setBusy(true)
    try {
      await shareSheet(page)
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not print the list.')
    }
    setBusy(false)
  }

  return (
    <>
      <button type="button" disabled={busy} onClick={() => void print('meals', mealPage)}>Print list</button>
      <button
        type="button"
        disabled={busy || !ingredientPage || ingredientPage.items.length === 0}
        onClick={() => ingredientPage && void print('ingredients', ingredientPage)}
      >
        Print ingredients
      </button>
      {ingredientPage?.items.length === 0 ? <p className="muted">These meals have no saved ingredients.</p> : null}
      {viaShareSheet ? <p className="muted">Choose Print in the window that opens, then pick the printer.</p> : null}
      {createPortal(
        <div className={sheet.bulleted ? 'print-sheet bulleted' : 'print-sheet'}>
          <h1>{sheet.title}</h1>
          {sheet.intro.map((line) => <p key={line}>{line}</p>)}
          <ul>
            {sheet.items.map((item, index) => (
              <li key={`${index}-${item.name}`}>
                {sheet.bulleted ? item.name : <strong>{item.name}</strong>}
                {item.note ? <div>{item.note}</div> : null}
              </li>
            ))}
          </ul>
          {sheet.footer.map((line) => <p key={line}>{line}</p>)}
        </div>,
        document.body,
      )}
    </>
  )
}
