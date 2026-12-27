import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { cookedCounts, cookedLabel } from '../lib/pages.ts'
import { getSupabase } from '../lib/supabase.ts'
import type { Meal } from '../lib/types.ts'

export function MealDetailPage() {
  const { id } = useParams()
  const [meal, setMeal] = useState<Meal | null>(null)
  const [cooked, setCooked] = useState(0)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    void getSupabase().from('meals').select('*').eq('id', id).maybeSingle().then(async ({ data, error: loadError }) => {
      if (loadError) setError(loadError.message)
      setMeal((data as Meal) ?? null)
      if (data) {
        const counts = await cookedCounts([id])
        setCooked(counts[id] ?? 0)
      }
    })
  }, [id])

  async function madeIt() {
    if (!meal) return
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
      meal_id: meal.id,
      meal_name: meal.name,
      cooked_on: today,
      recorded_by: userData.user.id,
    })
    if (insertError) setError(insertError.message)
    else {
      setMessage('Marked Made it for today.')
      const counts = await cookedCounts([meal.id])
      setCooked(counts[meal.id] ?? 0)
    }
  }

  if (!meal) return <p>{error || 'Loading meal…'}</p>

  return (
    <section className="stack">
      <h1>{meal.name}</h1>
      <p className="muted">{cookedLabel(cooked)}</p>
      {meal.is_favorite ? <p>Household favorite</p> : null}
      {meal.rating !== null ? <p className="muted">Rating {meal.rating}</p> : null}
      {meal.source_url ? <p><a href={meal.source_url} target="_blank" rel="noreferrer">{meal.source_text ?? meal.source_url}</a></p> : meal.source_text ? <p>{meal.source_text}</p> : null}
      <p className="muted">
        {[meal.servings, meal.prep_minutes !== null ? `Prep ${meal.prep_minutes} min` : null, meal.cook_minutes !== null ? `Cook ${meal.cook_minutes} min` : null]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {!meal.is_archived ? <button type="button" onClick={() => void madeIt()}>Made it</button> : <p>This meal is archived.</p>}
      {message ? <p>{message}</p> : null}
      {error ? <p className="error">{error}</p> : null}
      <div className="card">
        <h2>Ingredients</h2>
        <pre className="plain">{meal.ingredients || 'No imported ingredients.'}</pre>
      </div>
      <div className="card">
        <h2>Directions</h2>
        <pre className="plain">{meal.directions || 'No imported directions.'}</pre>
      </div>
    </section>
  )
}
