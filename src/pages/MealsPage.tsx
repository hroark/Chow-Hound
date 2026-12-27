import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { getSupabase } from '../lib/supabase.ts'
import type { Meal, MealTag, Tag } from '../lib/types.ts'

export function MealsPage() {
  const [meals, setMeals] = useState<Meal[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [mealTags, setMealTags] = useState<MealTag[]>([])
  const [query, setQuery] = useState('')
  const [tagId, setTagId] = useState('')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const supabase = getSupabase()
    void Promise.all([
      supabase.from('meals').select('*').eq('is_archived', false).order('name'),
      supabase.from('tags').select('*').order('name'),
      supabase.from('meal_tags').select('*'),
    ]).then(([mealRes, tagRes, linkRes]) => {
      if (mealRes.error || tagRes.error || linkRes.error) {
        setError(mealRes.error?.message ?? tagRes.error?.message ?? linkRes.error?.message ?? 'Could not load meals.')
        return
      }
      setMeals((mealRes.data ?? []) as Meal[])
      setTags((tagRes.data ?? []) as Tag[])
      setMealTags((linkRes.data ?? []) as MealTag[])
    })
  }, [])

  const visible = useMemo(() => {
    return meals.filter((meal) => {
      if (favoritesOnly && !meal.is_favorite) return false
      if (query && !meal.name.toLowerCase().includes(query.toLowerCase())) return false
      if (tagId && !mealTags.some((link) => link.meal_id === meal.id && link.tag_id === tagId)) return false
      return true
    })
  }, [meals, mealTags, query, tagId, favoritesOnly])

  return (
    <section>
      <h1>Recipes</h1>
      <div className="card stack">
        <label>Search
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Meal name" />
        </label>
        <label>Tag
          <select value={tagId} onChange={(e) => setTagId(e.target.value)}>
            <option value="">All tags</option>
            {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
          </select>
        </label>
        <label className="row">
          <input type="checkbox" checked={favoritesOnly} onChange={(e) => setFavoritesOnly(e.target.checked)} />
          Household favorites only
        </label>
      </div>
      {error ? <p className="error">{error}</p> : null}
      <div className="card">
        {meals.length === 0 ? <p>No meals yet. The admin can add one or import from Recipe Keeper.</p> : null}
        {meals.length > 0 && visible.length === 0 && favoritesOnly ? <p>No household favorites match this filter.</p> : null}
        {meals.length > 0 && visible.length === 0 && !favoritesOnly ? <p>No meals match that search.</p> : null}
        {visible.map((meal) => (
          <div className="meal" key={meal.id}>
            <div>
              <Link to={`/meals/${meal.id}`}>{meal.name}</Link>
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
    </section>
  )
}
