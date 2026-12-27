import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { cookedCounts, cookedLabel, fetchAllRows } from '../lib/pages.ts'
import { getSupabase } from '../lib/supabase.ts'
import type { Meal, MealTag, Tag } from '../lib/types.ts'

const PAGE_SIZE = 20

export function MealsPage() {
  const [meals, setMeals] = useState<Meal[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [mealTags, setMealTags] = useState<MealTag[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [query, setQuery] = useState('')
  const [tagId, setTagId] = useState('')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    void fetchAllRows<Tag>((from, to) => getSupabase().from('tags').select('*').order('name').range(from, to))
      .then(setTags)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load tags.'))
  }, [])

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void load().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load meals.'))
    }, 150)
    return () => window.clearTimeout(handle)
  }, [query, tagId, favoritesOnly, page])

  async function load() {
    setError('')
    const { data, error: searchError } = await getSupabase().rpc('search_active_meals', {
      p_query: query,
      p_tag_id: tagId || null,
      p_favorites_only: favoritesOnly,
      p_limit: PAGE_SIZE,
      p_offset: page * PAGE_SIZE,
    })
    if (searchError) throw new Error(searchError.message)
    const rows = (data ?? []) as (Meal & { total_count: number })[]
    setMeals(rows)
    setTotal(Number(rows[0]?.total_count ?? 0))
    const ids = rows.map((meal) => meal.id)
    if (ids.length === 0) {
      setMealTags([])
      setCounts({})
      return
    }
    const [links, tallies] = await Promise.all([
      fetchAllRows<MealTag>((from, to) => getSupabase().from('meal_tags').select('*').in('meal_id', ids).range(from, to)),
      cookedCounts(ids),
    ])
    setMealTags(links)
    setCounts(tallies)
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <section>
      <h1>Recipes</h1>
      <div className="card stack">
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
        <label>Tag
          <select
            value={tagId}
            onChange={(e) => {
              setTagId(e.target.value)
              setPage(0)
            }}
          >
            <option value="">All tags</option>
            {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
          </select>
        </label>
        <label className="row tap">
          <input
            type="checkbox"
            checked={favoritesOnly}
            onChange={(e) => {
              setFavoritesOnly(e.target.checked)
              setPage(0)
            }}
          />
          Household favorites only
        </label>
      </div>
      {error ? <p className="error">{error}</p> : null}
      <div className="card">
        {total === 0 && !query && !tagId && !favoritesOnly ? <p>No meals yet. The admin can add one or import from Recipe Keeper.</p> : null}
        {total === 0 && favoritesOnly ? <p>No household favorites match this filter.</p> : null}
        {total === 0 && (query || tagId) && !favoritesOnly ? <p>No meals match that search.</p> : null}
        {meals.map((meal) => (
          <div className="meal" key={meal.id}>
            <div>
              <Link to={`/meals/${meal.id}`}>{meal.name}</Link>
              <div className="muted">{cookedLabel(counts[meal.id])}</div>
              {meal.is_favorite ? <div className="muted">Household favorite</div> : null}
              <div>
                {mealTags.filter((link) => link.meal_id === meal.id).map((link) => {
                  const tag = tags.find((item) => item.id === link.tag_id)
                  return tag ? <span className="tag" key={tag.id}>{tag.name}</span> : null
                })}
              </div>
            </div>
          </div>
        ))}
      </div>
      {total > PAGE_SIZE ? (
        <div className="row">
          <button type="button" className="secondary" disabled={page === 0} onClick={() => setPage((current) => current - 1)}>Previous</button>
          <span className="muted">Page {page + 1} of {pages}</span>
          <button type="button" className="secondary" disabled={page + 1 >= pages} onClick={() => setPage((current) => current + 1)}>Next</button>
        </div>
      ) : null}
    </section>
  )
}
