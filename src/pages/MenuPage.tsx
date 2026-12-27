import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { loadCurrentRound, nightLabel, type RoundBundle } from '../lib/round.ts'

export function MenuPage() {
  const [bundle, setBundle] = useState<RoundBundle | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    void loadCurrentRound().then(setBundle).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load the menu.'))
  }, [])

  if (!bundle) return <p>{error || 'Loading…'}</p>
  if (!bundle.round || bundle.round.status !== 'published') {
    return (
      <section className="stack">
        <h1>Menu</h1>
        <p>The menu is not published yet.</p>
        <Link to="/">Back to the round</Link>
      </section>
    )
  }

  return (
    <section className="stack">
      <h1>Menu</h1>
      {bundle.nights.map((night) => {
        const dinner = bundle.dinners.find((item) => item.id === night.dinner_id)
        return (
          <div className="card" key={night.planned_on}>
            <h2>{night.planned_on}</h2>
            <p>{nightLabel(night.kind, dinner?.display_name)}</p>
          </div>
        )
      })}
    </section>
  )
}
