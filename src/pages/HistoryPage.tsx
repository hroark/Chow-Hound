import { useEffect, useState } from 'react'
import { getSupabase } from '../lib/supabase.ts'
import { chicagoYmd } from '../shared/chicago.ts'
import { filterHistoryLast30Days, historyWindowStart } from '../shared/history.ts'
import type { HistoryRow } from '../lib/types.ts'
import { useAuth } from '../auth/AuthProvider.tsx'

export function HistoryPage() {
  const { profile } = useAuth()
  const [rows, setRows] = useState<HistoryRow[]>([])
  const [error, setError] = useState('')
  const today = chicagoYmd()

  async function load() {
    const { data, error: loadError } = await getSupabase()
      .from('meal_history')
      .select('*')
      .gte('cooked_on', historyWindowStart(today))
      .lte('cooked_on', today)
      .order('cooked_on', { ascending: false })
    if (loadError) setError(loadError.message)
    setRows(filterHistoryLast30Days((data ?? []) as HistoryRow[], today))
  }

  useEffect(() => { void load() }, [])

  async function saveDate(id: string, cookedOn: string) {
    const { error: updateError } = await getSupabase().from('meal_history').update({ cooked_on: cookedOn }).eq('id', id)
    if (updateError) setError(updateError.message)
    await load()
  }

  async function remove(id: string) {
    const { error: deleteError } = await getSupabase().from('meal_history').delete().eq('id', id)
    if (deleteError) setError(deleteError.message)
    await load()
  }

  return (
    <section>
      <h1>History</h1>
      <p className="muted">Meals made in the last 30 days. Older records stay saved.</p>
      {error ? <p className="error">{error}</p> : null}
      <div className="card">
        {rows.length === 0 ? <p>No meals recorded in the last 30 days.</p> : null}
        {rows.map((row) => (
          <div className="meal" key={row.id}>
            <div>
              <strong>{row.meal_name}</strong>
              <div className="muted">{row.cooked_on}</div>
            </div>
            {profile?.is_admin ? (
              <div className="row">
                <input type="date" defaultValue={row.cooked_on} onBlur={(e) => void saveDate(row.id, e.target.value)} />
                <button type="button" className="danger" onClick={() => void remove(row.id)}>Delete</button>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  )
}
