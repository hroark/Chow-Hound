import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { getSupabase, invokeFunction } from '../lib/supabase.ts'
import type { Profile } from '../lib/types.ts'

type AuthState = {
  loading: boolean
  setupNeeded: boolean
  session: Session | null
  profile: Profile | null
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [setupNeeded, setSetupNeeded] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)

  async function loadProfile(nextSession: Session | null) {
    if (!nextSession) {
      setProfile(null)
      return
    }
    const supabase = getSupabase()
    const { data } = await supabase
      .from('profiles')
      .select('id, email, display_name, is_admin, is_active')
      .eq('id', nextSession.user.id)
      .maybeSingle()
    if (!data || !data.is_active) {
      await supabase.auth.signOut()
      setSession(null)
      setProfile(null)
      return
    }
    setProfile(data)
  }

  async function refresh() {
    const supabase = getSupabase()
    try {
      const { data } = await supabase.rpc('setup_needed')
      setSetupNeeded(Boolean(data))
    } catch {
      try {
        const status = await invokeFunction<{ setupNeeded: boolean }>('setup-status')
        setSetupNeeded(status.setupNeeded)
      } catch {
        setSetupNeeded(false)
      }
    }
    const { data } = await supabase.auth.getSession()
    setSession(data.session)
    await loadProfile(data.session)
  }

  useEffect(() => {
    const supabase = getSupabase()
    void refresh().finally(() => setLoading(false))
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      void loadProfile(next)
    })
    const refreshTimer = window.setInterval(() => {
      void supabase.auth.getSession()
    }, 10 * 60 * 1000)
    return () => {
      data.subscription.unsubscribe()
      window.clearInterval(refreshTimer)
    }
  }, [])

  const value = useMemo<AuthState>(
    () => ({
      loading,
      setupNeeded,
      session,
      profile,
      refresh,
      signOut: async () => {
        await getSupabase().auth.signOut()
        setProfile(null)
        setSession(null)
      },
    }),
    [loading, setupNeeded, session, profile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('AuthProvider missing')
  return value
}
