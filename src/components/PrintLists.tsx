import { useEffect, useMemo, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { ingredientSheet, mealSheet, printsThroughShareSheet, shareSheets, type MealIngredients, type PrintSheet } from '../lib/print.ts'
import { getSupabase } from '../lib/supabase.ts'
import type { ChosenMeal } from '../lib/round.ts'

/**
 * Print buttons plus the pages they print. The pages sit outside the app shell, hidden on screen,
 * and index.css prints them in place of the app. The device's print window picks the printer.
 */
export function PrintLists({
  meals,
  votingClosedAt,
  onError,
}: {
  meals: ChosenMeal[]
  votingClosedAt: string | null
  onError: (message: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [details, setDetails] = useState<MealIngredients[] | null>(null)
  const [showing, setShowing] = useState<'meals' | 'ingredients' | 'both'>('meals')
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

  const mealPage = mealSheet(meals, votingClosedAt)
  const ingredientPage = useMemo(
    () => (details ? ingredientSheet(meals, details) : null),
    [meals, details],
  )
  const hasIngredients = Boolean(ingredientPage && ingredientPage.items.length > 0)

  function sheetsFor(which: typeof showing): PrintSheet[] {
    if (which === 'meals' || !ingredientPage) return [mealPage]
    return which === 'both' ? [mealPage, ingredientPage] : [ingredientPage]
  }

  async function print(which: typeof showing) {
    if (!viaShareSheet) {
      // The pages have to be on the document before the print window reads them.
      flushSync(() => setShowing(which))
      window.print()
      return
    }
    onError('')
    setBusy(true)
    try {
      await shareSheets(sheetsFor(which))
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not print the list.')
    }
    setBusy(false)
  }

  return (
    <>
      <div className="print-choices" role="group" aria-label="Print">
        <button type="button" disabled={busy} onClick={() => void print('meals')}>Print meal list</button>
        <button type="button" disabled={busy || !hasIngredients} onClick={() => void print('ingredients')}>Print ingredient list</button>
        <button type="button" disabled={busy || !hasIngredients} onClick={() => void print('both')}>Print both</button>
      </div>
      {ingredientPage && !hasIngredients ? <p className="muted">These meals have no saved ingredients.</p> : null}
      {viaShareSheet ? <p className="muted">Choose Print in the window that opens, then pick the printer.</p> : null}
      {createPortal(
        <div className="print-sheets">
          {sheetsFor(showing).map((sheet) => (
            <div className="print-sheet" key={sheet.fileName}>
              <h1 className={sheet.boldTitle ? 'bold' : undefined}>{sheet.title}</h1>
              <ul>
                {sheet.items.map((item, index) => (
                  <li key={`${index}-${item.name}`}>
                    {item.name}
                    {item.note ? <div className="note">{item.note}</div> : null}
                  </li>
                ))}
              </ul>
              {sheet.footer.map((line) => <p key={line}>{line}</p>)}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </>
  )
}
