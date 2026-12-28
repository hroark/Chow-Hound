import { useEffect, useState } from 'react'
import { getSupabase } from '../lib/supabase.ts'
import type { Meal } from '../lib/types.ts'

const PAGE_SIZE = 20

export function HomeRecipes({
  potOpen,
  inPot,
  addingId,
  onOpen,
  onAdd,
}: {
  potOpen: boolean
  inPot: string[]
  addingId: string | null
  onOpen: (mealId: string) => void
  onAdd: (meal: Meal) => void
}) {
  const [meals, setMeals] = useState<Meal[]>([])
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void load().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load meals.'))
    }, 150)
    return () => window.clearTimeout(handle)
  }, [query, page])

  async function load() {
    setError('')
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
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="card stack">
      <h2>Recipes</h2>
      <p className="muted">{potOpen ? 'Tap Add to put a recipe in the Pot.' : 'Add turns on when a round is open.'}</p>
      <label>Search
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
      {total === 0 && !query ? <p>No meals yet. The admin can add one or import from Recipe Keeper.</p> : null}
      {total === 0 && query ? <p>No meals match that search.{potOpen ? ' You can type it in under The Pot.' : ''}</p> : null}
      {meals.map((meal) => (
        <div className="meal" key={meal.id}>
          <div>
            <button type="button" className="linkish" onClick={() => onOpen(meal.id)}>{meal.name}</button>
            {meal.is_favorite ? <div className="muted">Household favorite</div> : null}
          </div>
          {inPot.includes(meal.id) ? (
            <span className="in-pot">In the Pot</span>
          ) : (
            <button
              type="button"
              aria-label={`Add ${meal.name} to the Pot`}
              disabled={!potOpen || addingId !== null}
              onClick={() => onAdd(meal)}
            >
              {addingId === meal.id ? 'Adding…' : 'Add'}
            </button>
          )}
        </div>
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
