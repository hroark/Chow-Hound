import { useEffect, useState, type FormEvent } from 'react'
import { getSupabase } from '../lib/supabase.ts'
import type { Meal, Message, Profile } from '../lib/types.ts'
import { useAuth } from '../auth/AuthProvider.tsx'

export function MessagesPage() {
  const { profile } = useAuth()
  const [messages, setMessages] = useState<Message[]>([])
  const [people, setPeople] = useState<Profile[]>([])
  const [meals, setMeals] = useState<Meal[]>([])
  const [body, setBody] = useState('')
  const [mealId, setMealId] = useState('')
  const [error, setError] = useState('')

  async function load() {
    const supabase = getSupabase()
    const [messageRes, peopleRes, mealRes] = await Promise.all([
      supabase.from('meal_messages').select('*').order('created_at', { ascending: true }),
      supabase.from('profiles').select('id, email, display_name, is_admin, is_active'),
      supabase.from('meals').select('id, name').eq('is_archived', false).order('name'),
    ])
    setMessages((messageRes.data ?? []) as Message[])
    setPeople((peopleRes.data ?? []) as Profile[])
    setMeals((mealRes.data ?? []) as Meal[])
  }

  useEffect(() => { void load() }, [])

  async function send(event: FormEvent) {
    event.preventDefault()
    if (!profile) return
    const { error: insertError } = await getSupabase().from('meal_messages').insert({
      user_id: profile.id,
      meal_id: mealId || null,
      body: body.trim(),
    })
    if (insertError) setError(insertError.message)
    else {
      setBody('')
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
              {message.meal_id ? <div className="muted">{meals.find((meal) => meal.id === message.meal_id)?.name}</div> : null}
              <p>{message.body}</p>
            </div>
            {profile?.is_admin ? <button type="button" className="secondary" onClick={() => void remove(message.id)}>Delete</button> : null}
          </div>
        ))}
      </div>
      <form className="card stack" onSubmit={(event) => void send(event)}>
        <label>Meal, optional
          <select value={mealId} onChange={(e) => setMealId(e.target.value)}>
            <option value="">General meal discussion</option>
            {meals.map((meal) => <option key={meal.id} value={meal.id}>{meal.name}</option>)}
          </select>
        </label>
        <label>Message
          <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} required />
        </label>
        {error ? <p className="error">{error}</p> : null}
        <button type="submit">Send</button>
      </form>
    </section>
  )
}
