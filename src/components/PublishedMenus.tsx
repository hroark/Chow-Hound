import { useEffect, useState } from 'react'
import { PublishedMenuCook } from './PublishedMenuCook.tsx'
import { fetchAllRows } from '../lib/pages.ts'
import { getSupabase } from '../lib/supabase.ts'
import { dishesForDinner, formatPlanDay, madeItAvailable, nightLabel, showPublishedDinnerName, type RoundBundle } from '../lib/round.ts'

export function PublishedMenus({
  menus,
  isCook,
  onOpenMeal,
  onReload,
  onError,
}: {
  menus: RoundBundle[]
  isCook: boolean
  onOpenMeal: (mealId: string) => void
  onReload: () => Promise<void>
  onError: (message: string) => void
}) {
  const [madeToday, setMadeToday] = useState<string[]>([])
  const [today, setToday] = useState('')
  const [message, setMessage] = useState('')

  async function loadMadeToday() {
    const supabase = getSupabase()
    const { data: chicagoToday, error: todayError } = await supabase.rpc('chicago_today')
    if (todayError) throw new Error(todayError.message)
    const todayYmd = String(chicagoToday ?? '')
    setToday(todayYmd)
    const rows = await fetchAllRows<{ meal_id: string }>((from, to) =>
      supabase.from('meal_history').select('meal_id').eq('cooked_on', todayYmd).range(from, to),
    )
    setMadeToday(rows.map((row) => row.meal_id))
  }

  useEffect(() => {
    if (menus.length === 0) return
    void loadMadeToday().catch((err: unknown) => onError(err instanceof Error ? err.message : 'Could not load Made it.'))
  }, [menus, onError])

  async function madeIt(mealId: string, mealName: string) {
    onError('')
    setMessage('')
    const supabase = getSupabase()
    const { data: userData } = await supabase.auth.getUser()
    const { data: today, error: todayError } = await supabase.rpc('chicago_today')
    if (todayError || !userData.user) {
      onError(todayError?.message ?? 'Sign in required.')
      return
    }
    const { error: insertError } = await supabase.from('meal_history').insert({
      meal_id: mealId,
      meal_name: mealName,
      cooked_on: today,
      recorded_by: userData.user.id,
    })
    if (insertError) onError(insertError.message)
    else {
      setMessage(`Marked ${mealName} Made it for today.`)
      await loadMadeToday()
    }
  }

  if (menus.length === 0) return null

  return (
    <>
      {message ? <p>{message}</p> : null}
      {menus.map((bundle) => (
        <div className="stack" key={bundle.round?.id}>
          {bundle.nights.map((night) => {
            const dinner = bundle.dinners.find((item) => item.id === night.dinner_id)
            const dishes = dishesForDinner(bundle, night.dinner_id)
            const showMadeIt = madeItAvailable(night.planned_on, today)
            return (
              <div className="card stack" key={`${bundle.round?.id}-${night.planned_on}`}>
                <h2>{formatPlanDay(night.planned_on)}</h2>
                {showPublishedDinnerName(night.kind, dishes.length) ? (
                  <p>
                    {night.kind === 'dinner' && dishes.length > 1
                      ? dishes.map((dish, index) => (
                        <span key={dish.meal_id}>
                          {index > 0 ? ' + ' : null}
                          <button type="button" className="linkish" onClick={() => onOpenMeal(dish.meal_id)}>{dish.dish_name}</button>
                        </span>
                      ))
                      : nightLabel(night.kind, dinner?.display_name)}
                  </p>
                ) : null}
                {night.kind === 'dinner' ? dishes.map((dish) => (
                  <div className="meal" key={dish.meal_id}>
                    <button type="button" className="linkish" onClick={() => onOpenMeal(dish.meal_id)}>{dish.dish_name}</button>
                    {!showMadeIt ? null : madeToday.includes(dish.meal_id) ? (
                      <span className="muted">Made it today</span>
                    ) : (
                      <button type="button" onClick={() => void madeIt(dish.meal_id, dish.dish_name)}>Made it</button>
                    )}
                  </div>
                )) : null}
              </div>
            )
          })}
          {isCook ? (
            <PublishedMenuCook
              bundle={bundle}
              today={today}
              onOpenMeal={onOpenMeal}
              onReload={onReload}
              onError={onError}
            />
          ) : null}
        </div>
      ))}
    </>
  )
}
