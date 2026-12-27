import { useEffect, useState, type FormEvent } from 'react'
import { MealSearch } from '../components/MealSearch.tsx'
import { QUERY_PAGE, fetchAllRows } from '../lib/pages.ts'
import { getSupabase } from '../lib/supabase.ts'
import type { Meal, Message, Profile } from '../lib/types.ts'
import { useAuth } from '../auth/AuthProvider.tsx'

export function MessagesPage() {
  const { profile } = useAuth()
  const [messages, setMessages] = useState<Message[]>([])
  const [people, setPeople] = useState<Profile[]>([])
  const [mealNames, setMealNames] = useState<Record<string, string>>({})
  const [body, setBody] = useState('')
  const [meal, setMeal] = useState<Meal | null>(null)
  const [pickingMeal, setPickingMeal] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    const supabase = getSupabase()
    const [nextMessages, nextPeople] = await Promise.all([
      fetchAllRows<Message>((from, to) => supabase.from('meal_messages').select('*').order('created_at', { ascending: true }).range(from, to)),
      fetchAllRows<Profile>((from, to) => supabase.from('profiles').select('id, email, display_name, is_admin, is_active').range(from, to)),
    ])
    setMessages(nextMessages)
    setPeople(nextPeople)
    const ids = [...new Set(nextMessages.map((message) => message.meal_id).filter((id): id is string => Boolean(id)))]
    if (ids.length === 0) {
      setMealNames({})
      return
    }
    const meals: { id: string; name: string }[] = []
    for (let i = 0; i < ids.length; i += QUERY_PAGE) {
      const chunk = ids.slice(i, i + QUERY_PAGE)
      meals.push(...await fetchAllRows<{ id: string; name: string }>((from, to) =>
        supabase.from('meals').select('id, name').in('id', chunk).range(from, to),
      ))
    }
    setMealNames(Object.fromEntries(meals.map((item) => [item.id, item.name])))
  }

  useEffect(() => { void load().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load messages.')) }, [])

  async function send(event: FormEvent) {
    event.preventDefault()
    if (!profile) return
    const { error: insertError } = await getSupabase().from('meal_messages').insert({
      user_id: profile.id,
      meal_id: meal?.id ?? null,
      body: body.trim(),
    })
    if (insertError) setError(insertError.message)
    else {
      setBody('')
      setMeal(null)
      await load()
    }
  }

  async function remove(id: string) {
    await getSupabase().from('meal_messages').delete().eq('id', id)
    await load()
  }

  return (
    <section className="stack">
      <h1>Meal talk</h1>
      <p className="muted">This thread is only for discussing meals.</p>
      <div className="card">
        {messages.length === 0 ? <p>No meal messages yet.</p> : null}
        {messages.map((message) => (
          <div className="meal" key={message.id}>
            <div>
              <strong>{people.find((person) => person.id === message.user_id)?.display_name ?? 'Someone'}</strong>
              {message.meal_id ? <div className="muted">{mealNames[message.meal_id] ?? 'Meal'}</div> : null}
              <p>{message.body}</p>
            </div>
            {profile?.is_admin ? <button type="button" className="secondary" onClick={() => void remove(message.id)}>Delete</button> : null}
          </div>
        ))}
      </div>
      <form className="card stack" onSubmit={(event) => void send(event)}>
        <p>Meal, optional: {meal ? meal.name : 'General meal discussion'}</p>
        <button type="button" className="secondary" onClick={() => setPickingMeal((current) => !current)}>
          {pickingMeal ? 'Hide recipe search' : 'Choose a meal'}
        </button>
        {pickingMeal ? (
          <MealSearch
            onPick={(next) => {
              setMeal(next)
              setPickingMeal(false)
            }}
          />
        ) : null}
        {meal ? <button type="button" className="secondary" onClick={() => setMeal(null)}>Clear meal</button> : null}
        <label>Message
          <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} required />
        </label>
        {error ? <p className="error">{error}</p> : null}
        <button type="submit">Send</button>
      </form>
    </section>
  )
}
