import { useEffect, useState, type FormEvent } from 'react'
import { getSupabase } from '../lib/supabase.ts'
import type { Suggestion } from '../lib/types.ts'
import { useAuth } from '../auth/AuthProvider.tsx'

export function SuggestionsPage() {
  const { profile } = useAuth()
  const [text, setText] = useState('')
  const [rows, setRows] = useState<Suggestion[]>([])
  const [error, setError] = useState('')

  async function load() {
    const { data } = await getSupabase().from('meal_suggestions').select('*').order('created_at', { ascending: false })
    setRows((data ?? []) as Suggestion[])
  }

  useEffect(() => { void load() }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!profile) return
    const { error: insertError } = await getSupabase().from('meal_suggestions').insert({
      user_id: profile.id,
      text: text.trim(),
      status: 'pending',
    })
    if (insertError) setError(insertError.message)
    else {
      setText('')
      await load()
    }
  }

  async function withdraw(id: string) {
    await getSupabase().from('meal_suggestions').update({ status: 'withdrawn' }).eq('id', id)
    await load()
  }

  async function resolve(id: string, status: 'accepted' | 'dismissed', name: string) {
    const supabase = getSupabase()
    if (status === 'accepted') {
      const { data: meal, error: mealError } = await supabase.from('meals').insert({ name: name.trim() }).select('id').single()
      if (mealError || !meal) {
        setError(mealError?.message ?? 'Could not add meal.')
        return
      }
      await supabase.from('meal_suggestions').update({
        status,
        meal_id: meal.id,
        resolved_at: new Date().toISOString(),
        resolved_by: profile?.id,
      }).eq('id', id)
    } else {
      await supabase.from('meal_suggestions').update({
        status,
        resolved_at: new Date().toISOString(),
        resolved_by: profile?.id,
      }).eq('id', id)
    }
    await load()
  }

  return (
    <section className="stack">
      <h1>Suggestions</h1>
      <form className="card stack" onSubmit={(event) => void submit(event)}>
        <label>Meal name
          <input value={text} onChange={(e) => setText(e.target.value)} required />
        </label>
        <button type="submit">Suggest</button>
      </form>
      {error ? <p className="error">{error}</p> : null}
      <div className="card">
        {rows.map((row) => (
          <div className="meal" key={row.id}>
            <div>
              <strong>{row.text}</strong>
              <div className="muted">{row.status}</div>
            </div>
            <div className="row">
              {row.status === 'pending' && row.user_id === profile?.id ? (
                <button type="button" className="secondary" onClick={() => void withdraw(row.id)}>Withdraw</button>
              ) : null}
              {row.status === 'pending' && profile?.is_admin ? (
                <>
                  <button type="button" onClick={() => void resolve(row.id, 'accepted', row.text)}>Accept</button>
                  <button type="button" className="secondary" onClick={() => void resolve(row.id, 'dismissed', row.text)}>Dismiss</button>
                </>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
