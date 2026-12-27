import { useEffect, useState } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider.tsx'
import { BrandLogo } from './components/BrandLogo.tsx'
import { readConfig } from './lib/config.ts'
import { applyTheme } from './lib/theme.ts'
import { AccountPage } from './pages/AccountPage.tsx'
import { AdminPage } from './pages/AdminPage.tsx'
import { HistoryPage } from './pages/HistoryPage.tsx'
import { HomePage } from './pages/HomePage.tsx'
import { MealDetailPage } from './pages/MealDetailPage.tsx'
import { MealsPage } from './pages/MealsPage.tsx'
import { MenuPage } from './pages/MenuPage.tsx'
import { MessagesPage } from './pages/MessagesPage.tsx'
import { PlanPage } from './pages/PlanPage.tsx'
import { ResultsPage } from './pages/ResultsPage.tsx'
import { SetupPage } from './pages/SetupPage.tsx'
import { SignInPage } from './pages/SignInPage.tsx'
import { SuggestPage } from './pages/SuggestPage.tsx'
import { VotePage } from './pages/VotePage.tsx'

export default function App() {
  if (!readConfig()) return <ConfigNeeded />
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  )
}

function ConfigNeeded() {
  useEffect(() => {
    applyTheme('member')
  }, [])

  return (
    <div className="center-screen">
      <div className="card stack">
        <BrandLogo />
        <h1 className="brand">Chow Hound</h1>
        <p>This build is ready for a Supabase project. Set these environment variables, then reload:</p>
        <p><code>VITE_SUPABASE_URL</code></p>
        <p><code>VITE_SUPABASE_PUBLISHABLE_KEY</code></p>
        <p className="muted">If the dashboard still shows a legacy anon key, <code>VITE_SUPABASE_ANON_KEY</code> also works. Web Push also needs <code>VITE_VAPID_PUBLIC_KEY</code> in the frontend and VAPID keys in Edge Functions. Do not put a secret or service role key in the browser.</p>
      </div>
    </div>
  )
}

function Gate() {
  const { loading, setupNeeded, session, profile } = useAuth()
  const [offline, setOffline] = useState(!navigator.onLine)
  const isAdmin = Boolean(profile?.is_admin)

  useEffect(() => {
    const on = () => setOffline(false)
    const off = () => setOffline(true)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  useEffect(() => {
    applyTheme(isAdmin ? 'admin' : 'member')
  }, [isAdmin])

  if (loading) {
    return (
      <div className="center-screen">
        <div className="stack brand-loading">
          <BrandLogo />
          <p>Loading Chow Hound…</p>
        </div>
      </div>
    )
  }
  if (setupNeeded) return <SetupPage />
  if (!session || !profile) return <SignInPage />

  return (
    <div className={isAdmin ? 'app-shell theme-admin' : 'app-shell'}>
      {offline ? <div className="banner offline">You are offline. The round, recipes, history, and messages need a network connection.</div> : null}
      <header className="topbar">
        <div className="brand-lockup">
          <BrandLogo size="header" />
          <h1 className="brand visually-hidden">Chow Hound</h1>
        </div>
        <div className="who">
          {profile.display_name}
          {isAdmin ? <span className="role-pill">Admin</span> : null}
        </div>
      </header>
      <nav className="nav">
        <NavLink to="/" end>Home</NavLink>
        <NavLink to="/recipes">Recipes</NavLink>
        <NavLink to="/history">History</NavLink>
        <NavLink to="/messages">Talk</NavLink>
        <NavLink to="/account">Account</NavLink>
        {isAdmin ? <NavLink to="/admin">Admin</NavLink> : null}
      </nav>
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/recipes" element={<MealsPage />} />
          <Route path="/meals/:id" element={<MealDetailPage />} />
          <Route path="/suggest" element={<SuggestPage />} />
          <Route path="/vote" element={<VotePage />} />
          <Route path="/results" element={<ResultsPage />} />
          <Route path="/plan" element={<PlanPage />} />
          <Route path="/menu" element={<MenuPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/messages" element={<MessagesPage />} />
          <Route path="/suggestions" element={<SuggestPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}
