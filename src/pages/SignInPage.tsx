import { useState, type FormEvent } from 'react'
import { BrandLogo } from '../components/BrandLogo.tsx'
import { getSupabase } from '../lib/supabase.ts'

export function SignInPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const { error: signInError } = await getSupabase().auth.signInWithPassword({ email, password })
    if (signInError) setError(signInError.message)
    setBusy(false)
  }

  return (
    <div className="center-screen">
      <form className="card stack" onSubmit={(event) => void onSubmit(event)}>
        <BrandLogo />
        <h1 className="brand">Chow Hound</h1>
        <p className="muted">Sign in with your household email. Sessions stay signed in on this device.</p>
        <label>Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error ? <p className="error">{error}</p> : null}
        <button disabled={busy} type="submit">{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  )
}
