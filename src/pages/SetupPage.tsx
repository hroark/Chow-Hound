import { useState, type FormEvent } from 'react'
import { BrandLogo } from '../components/BrandLogo.tsx'
import { invokeFunction } from '../lib/supabase.ts'
import { useAuth } from '../auth/AuthProvider.tsx'

type Draft = { email: string; display_name: string; password: string; is_admin: boolean }

const empty = (admin: boolean): Draft => ({ email: '', display_name: '', password: '', is_admin: admin })

export function SetupPage() {
  const { refresh } = useAuth()
  const [accounts, setAccounts] = useState<Draft[]>([empty(true), empty(false), empty(false)])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await invokeFunction('bootstrap', { accounts })
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="center-screen">
      <form className="card stack" onSubmit={(event) => void onSubmit(event)}>
        <BrandLogo />
        <h1 className="brand">Chow Hound</h1>
        <p>First-run setup creates the three household accounts. After this, only the admin login can add people.</p>
        {accounts.map((account, index) => (
          <fieldset key={index} className="stack">
            <legend>{account.is_admin ? 'Admin' : `Member ${index}`}</legend>
            <label>Display name
              <input value={account.display_name} onChange={(e) => update(index, { display_name: e.target.value })} required />
            </label>
            <label>Email
              <input type="email" value={account.email} onChange={(e) => update(index, { email: e.target.value })} required />
            </label>
            <label>Password
              <input type="password" value={account.password} onChange={(e) => update(index, { password: e.target.value })} required minLength={8} />
            </label>
          </fieldset>
        ))}
        {error ? <p className="error">{error}</p> : null}
        <button disabled={busy} type="submit">{busy ? 'Creating…' : 'Create accounts'}</button>
      </form>
    </div>
  )

  function update(index: number, patch: Partial<Draft>) {
    setAccounts((current) => current.map((account, i) => (i === index ? { ...account, ...patch } : account)))
  }
}
