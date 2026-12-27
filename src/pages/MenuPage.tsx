import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchAllRows } from '../lib/pages.ts'
import { getSupabase } from '../lib/supabase.ts'
import { dishesForDinner, formatDates, loadPublishedMenus, nightLabel, type RoundBundle } from '../lib/round.ts'

export function MenuPage() {
  const [menus, setMenus] = useState<RoundBundle[] | null>(null)
  const [madeToday, setMadeToday] = useState<string[]>([])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function load() {
    const next = await loadPublishedMenus()
    setMenus(next)
    const supabase = getSupabase()
    const { data: today, error: todayError } = await supabase.rpc('chicago_today')
    if (todayError) throw new Error(todayError.message)
    const rows = await fetchAllRows<{ meal_id: string }>((from, to) =>
      supabase.from('meal_history').select('meal_id').eq('cooked_on', today).range(from, to),
    )
    setMadeToday(rows.map((row) => row.meal_id))
  }

  useEffect(() => {
    void load().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load the menu.'))
  }, [])

  async function madeIt(mealId: string, mealName: string) {
    setError('')
    setMessage('')
    const supabase = getSupabase()
    const { data: userData } = await supabase.auth.getUser()
    const { data: today, error: todayError } = await supabase.rpc('chicago_today')
    if (todayError || !userData.user) {
      setError(todayError?.message ?? 'Sign in required.')
      return
    }
    const { error: insertError } = await supabase.from('meal_history').insert({
      meal_id: mealId,
      meal_name: mealName,
      cooked_on: today,
      recorded_by: userData.user.id,
    })
    if (insertError) setError(insertError.message)
    else {
      setMessage(`Marked ${mealName} Made it for today.`)
      await load()
    }
  }

  if (!menus) return <p>{error || 'Loading…'}</p>
  if (menus.length === 0) {
    return (
      <section className="stack">
        <h1>Menu</h1>
        <p>No published menu is current.</p>
        <Link to="/">Back to the round</Link>
      </section>
    )
  }

  return (
    <section className="stack">
      <h1>Menu</h1>
      {message ? <p>{message}</p> : null}
      {error ? <p className="error">{error}</p> : null}
      {menus.map((bundle) => (
        <div className="stack" key={bundle.round?.id}>
          <h2>{formatDates(bundle.dates)}</h2>
          {bundle.nights.map((night) => {
            const dinner = bundle.dinners.find((item) => item.id === night.dinner_id)
            const dishes = dishesForDinner(bundle, night.dinner_id)
            return (
              <div className="card stack" key={`${bundle.round?.id}-${night.planned_on}`}>
                <h2>{night.planned_on}</h2>
                <p>{nightLabel(night.kind, dinner?.display_name)}</p>
                {night.kind === 'dinner' ? dishes.map((dish) => (
                  <div className="meal" key={dish.meal_id}>
                    <span>{dish.dish_name}</span>
                    {madeToday.includes(dish.meal_id) ? (
                      <span className="muted">Made it today</span>
                    ) : (
                      <button type="button" onClick={() => void madeIt(dish.meal_id, dish.dish_name)}>Made it</button>
                    )}
                  </div>
                )) : null}
              </div>
            )
          })}
        </div>
      ))}
    </section>
  )
}
