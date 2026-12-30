import { useEffect, useState } from 'react'
import { ConfirmClearPublishedMenu } from './ConfirmClearPublishedMenu.tsx'
import { MealNote } from './MealNote.tsx'
import { PrintLists } from './PrintLists.tsx'
import { ReopenPot } from './ReopenPot.tsx'
import { fetchAllRows } from '../lib/pages.ts'
import { getSupabase } from '../lib/supabase.ts'
import { chosenMealList, votingClosedAt, type RoundBundle } from '../lib/round.ts'

/** The shared list of meals to make. It has no days. */
export function ChosenMeals({
  bundle,
  isAdmin,
  canPrint,
  canReopen,
  onOpenMeal,
  onReopen,
  onAction,
  onError,
}: {
  bundle: RoundBundle
  isAdmin: boolean
  canPrint: boolean
  canReopen: boolean
  onOpenMeal: (mealId: string) => void
  onReopen: (local: string) => Promise<boolean>
  onAction: (action: string, body?: Record<string, unknown>) => Promise<boolean>
  onError: (message: string) => void
}) {
  const [madeToday, setMadeToday] = useState<string[]>([])
  const [confirmingClear, setConfirmingClear] = useState(false)
  const [reopening, setReopening] = useState(false)
  const roundId = bundle.round?.id
  const meals = chosenMealList(bundle)

  async function chicagoToday(): Promise<string> {
    const { data, error } = await getSupabase().rpc('chicago_today')
    if (error) throw new Error(error.message)
    return String(data)
  }

  async function loadMadeToday() {
    const today = await chicagoToday()
    const rows = await fetchAllRows<{ meal_id: string }>((from, to) =>
      getSupabase().from('meal_history').select('meal_id').eq('cooked_on', today).range(from, to),
    )
    setMadeToday(rows.map((row) => row.meal_id))
  }

  useEffect(() => {
    void loadMadeToday().catch((err: unknown) => onError(err instanceof Error ? err.message : 'Could not load Made it.'))
  }, [roundId, onError])

  async function madeIt(mealId: string, mealName: string) {
    onError('')
    try {
      const supabase = getSupabase()
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) throw new Error('Sign in required.')
      const { error } = await supabase.from('meal_history').insert({
        meal_id: mealId,
        meal_name: mealName,
        cooked_on: await chicagoToday(),
        recorded_by: userData.user.id,
      })
      if (error) throw new Error(error.message)
      await loadMadeToday()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not save Made it.')
    }
  }

  return (
    <div className="card stack">
      <h2>What we’re making</h2>
      <div>
        {meals.map((meal) => (
          <div className="meal" key={`${meal.dinnerId}-${meal.mealId}`}>
            <div>
              <button type="button" className="linkish" onClick={() => onOpenMeal(meal.mealId)}>{meal.name}</button>
              <MealNote note={meal.note} />
            </div>
            {madeToday.includes(meal.mealId) ? (
              <span className="muted">Made it today</span>
            ) : (
              <button type="button" className="secondary" aria-label={`Made ${meal.name}`} onClick={() => void madeIt(meal.mealId, meal.name)}>Made it</button>
            )}
          </div>
        ))}
      </div>
      {canPrint ? <PrintLists meals={meals} votingClosedAt={bundle.round ? votingClosedAt(bundle.round) : null} onError={onError} /> : null}
      {!canReopen ? null : reopening ? (
        <ReopenPot
          hint="This list goes back to being the open Pot. Its meals and votes are kept, and everyone can add meals and vote until the new end time. Meals already removed do not come back."
          onReopen={onReopen}
          onCancel={() => setReopening(false)}
        />
      ) : (
        <button type="button" className="secondary" onClick={() => setReopening(true)}>Reopen voting</button>
      )}
      {!isAdmin ? null : confirmingClear ? (
        <ConfirmClearPublishedMenu
          onConfirm={() => void onAction('clear_published_menu', { round_id: roundId }).then(() => setConfirmingClear(false))}
          onCancel={() => setConfirmingClear(false)}
        />
      ) : (
        <button type="button" className="warning" onClick={() => setConfirmingClear(true)}>Clear list</button>
      )}
    </div>
  )
}
