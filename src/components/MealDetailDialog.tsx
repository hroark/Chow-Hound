import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { cookedCounts, cookedLabel } from '../lib/pages.ts'
import { getSupabase } from '../lib/supabase.ts'
import type { Meal } from '../lib/types.ts'

export function MealDetailDialog({
  mealId,
  onClose,
}: {
  mealId: string
  onClose: () => void
}) {
  const [meal, setMeal] = useState<Meal | null>(null)
  const [cooked, setCooked] = useState(0)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    setMeal(null)
    setCooked(0)
    setMessage('')
    setError('')
    void getSupabase().from('meals').select('*').eq('id', mealId).maybeSingle().then(async ({ data, error: loadError }) => {
      if (cancelled) return
      if (loadError) setError(loadError.message)
      setMeal((data as Meal) ?? null)
      if (data) {
        const counts = await cookedCounts([mealId])
        if (!cancelled) setCooked(counts[mealId] ?? 0)
      }
    })
    return () => {
      cancelled = true
    }
  }, [mealId])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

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

  // Outside the app shell, because iPhones clip a fixed window to the scrolling page it sits in.
  return createPortal(
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        className="dialog card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="meal-detail-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="row dialog-head">
          <h2 id="meal-detail-title">{meal?.name ?? 'Meal'}</h2>
          <button type="button" className="secondary" onClick={onClose}>Close</button>
        </div>
        <div className="dialog-body stack">
          {!meal ? <p>{error || 'Loading meal…'}</p> : (
            <>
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
              {meal.ingredients || meal.directions ? (
                <>
                  <div>
                    <h3>Ingredients</h3>
                    <pre className="plain">{meal.ingredients || 'No imported ingredients.'}</pre>
                  </div>
                  <div>
                    <h3>Directions</h3>
                    <pre className="plain">{meal.directions || 'No imported directions.'}</pre>
                  </div>
                </>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
