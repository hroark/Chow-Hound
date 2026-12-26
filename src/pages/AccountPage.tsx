import { useState, type FormEvent } from 'react'
import { getSupabase } from '../lib/supabase.ts'
import { enablePush } from '../lib/push.ts'
import { useAuth } from '../auth/AuthProvider.tsx'

export function AccountPage() {
  const { profile, signOut } = useAuth()
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function changePassword(event: FormEvent) {
    event.preventDefault()
    setError('')
    const { error: updateError } = await getSupabase().auth.updateUser({ password })
    if (updateError) setError(updateError.message)
    else {
      setPassword('')
      setMessage('Password updated.')
    }
  }

  return (
    <section className="stack">
      <h1>Account</h1>
      <div className="card">
        <p>{profile?.display_name}</p>
        <p className="muted">{profile?.email}</p>
        <p>{profile?.is_admin ? 'Admin login' : 'Member'}</p>
      </div>
      <form className="card stack" onSubmit={(event) => void changePassword(event)}>
        <label>New password
          <input type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        <button type="submit">Change password</button>
      </form>
      <div className="card stack">
        <p>On iPhone, add Chow Hound to the Home Screen, open it there, then enable notifications.</p>
        <button type="button" onClick={() => void enablePush().then(setMessage).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not enable notifications.'))}>
          Enable notifications
        </button>
      </div>
      {message ? <p>{message}</p> : null}
      {error ? <p className="error">{error}</p> : null}
      <button type="button" className="secondary" onClick={() => void signOut()}>Sign out</button>
    </section>
  )
}
