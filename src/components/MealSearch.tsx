import { useEffect, useState } from 'react'
import { getSupabase } from '../lib/supabase.ts'
import type { Meal } from '../lib/types.ts'

const PAGE_SIZE = 20

export function MealSearch({
  onPick,
  onAdd,
  includeArchived = false,
}: {
  onPick?: (meal: Meal) => void
  onAdd?: (meal: Meal) => void
  includeArchived?: boolean
}) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [meals, setMeals] = useState<Meal[]>([])
  const [total, setTotal] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void load().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not search recipes.'))
    }, 150)
    return () => window.clearTimeout(handle)
  }, [query, page, includeArchived])

  async function load() {
    setError('')
    if (!includeArchived) {
      const { data, error: searchError } = await getSupabase().rpc('search_active_meals', {
        p_query: query,
        p_tag_id: null,
        p_favorites_only: false,
        p_limit: PAGE_SIZE,
        p_offset: page * PAGE_SIZE,
      })
      if (searchError) throw new Error(searchError.message)
      const rows = (data ?? []) as (Meal & { total_count: number })[]
      setMeals(rows)
      setTotal(Number(rows[0]?.total_count ?? 0))
      return
    }

    let request = getSupabase().from('meals').select('*', { count: 'exact' }).order('name')
    if (query.trim()) request = request.ilike('name', `%${query.trim()}%`)
    const from = page * PAGE_SIZE
    const { data, error: searchError, count } = await request.range(from, from + PAGE_SIZE - 1)
    if (searchError) throw new Error(searchError.message)
    setMeals((data ?? []) as Meal[])
    setTotal(count ?? 0)
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="stack">
      <label>Search recipes
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setPage(0)
          }}
          placeholder="Meal name"
        />
      </label>
      {error ? <p className="error">{error}</p> : null}
      {meals.map((meal) => (
        onAdd ? (
          <div className="meal" key={meal.id}>
            {onPick ? (
              <button type="button" className="linkish" onClick={() => onPick(meal)}>
                {meal.name}{meal.is_archived ? ' (archived)' : ''}
              </button>
            ) : (
              <span>{meal.name}{meal.is_archived ? ' (archived)' : ''}</span>
            )}
            <button type="button" onClick={() => onAdd(meal)}>Add</button>
          </div>
        ) : onPick ? (
          <button type="button" className="secondary" key={meal.id} onClick={() => onPick(meal)}>
            {meal.name}{meal.is_archived ? ' (archived)' : ''}
          </button>
        ) : (
          <p key={meal.id}>{meal.name}{meal.is_archived ? ' (archived)' : ''}</p>
        )
      ))}
      {total > PAGE_SIZE ? (
        <div className="row">
          <button type="button" className="secondary" disabled={page === 0} onClick={() => setPage((current) => current - 1)}>Previous</button>
          <span className="muted">Page {page + 1} of {pages}</span>
          <button type="button" className="secondary" disabled={page + 1 >= pages} onClick={() => setPage((current) => current + 1)}>Next</button>
        </div>
      ) : null}
    </div>
  )
}
