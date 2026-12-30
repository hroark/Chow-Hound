import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ChosenMeals } from '../components/ChosenMeals.tsx'
import { HomeRecipes } from '../components/HomeRecipes.tsx'
import { MealDetailDialog } from '../components/MealDetailDialog.tsx'
import { PotDinners } from '../components/PotDinners.tsx'
import { RoundControls } from '../components/RoundControls.tsx'
import { RoundResults } from '../components/RoundResults.tsx'
import { useAuth } from '../auth/AuthProvider.tsx'
import { getSupabase, invokeFunction } from '../lib/supabase.ts'
import {
  canPrintList,
  loadChosenMeals,
  loadCurrentRound,
  mealIdsInPot,
  roundIsOpen,
  timeLeftLabel,
  type RoundBundle,
} from '../lib/round.ts'
import { formatChicago } from '../shared/chicago.ts'
import { parseChicagoDeadline } from '../shared/deadline.ts'
import { validateEndTime } from '../shared/menu.ts'
import type { Meal } from '../lib/types.ts'

const REFRESH_MS = 30_000

export function HomePage() {
  const { profile } = useAuth()
  const isAdmin = Boolean(profile?.is_admin)
  const [bundle, setBundle] = useState<RoundBundle | null>(null)
  const [chosen, setChosen] = useState<RoundBundle | null>(null)
  const [voterCount, setVoterCount] = useState(0)
  const [now, setNow] = useState(() => new Date())
  const [endsAt, setEndsAt] = useState('')
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')
  const [openMealId, setOpenMealId] = useState<string | null>(null)
  const [addingId, setAddingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [current, shared, people] = await Promise.all([
      loadCurrentRound(),
      loadChosenMeals(),
      getSupabase().from('profiles').select('id', { count: 'exact', head: true }).eq('is_active', true),
    ])
    setBundle(current)
    setChosen(shared)
    setVoterCount(people.count ?? 0)
    setNow(new Date())
  }, [])

  useEffect(() => {
    void load().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load the round.'))
    // Pick up other people's meals and the closing time without a manual reload.
    const refresh = () => {
      setNow(new Date())
      if (document.visibilityState === 'visible') void load().catch(() => undefined)
    }
    const timer = window.setInterval(refresh, REFRESH_MS)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [load])

  async function run(action: string, body: Record<string, unknown> = {}): Promise<boolean> {
    setError('')
    try {
      await invokeFunction('dinner-round', { action, round_id: bundle?.round?.id, ...body })
      await load()
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the round.')
      return false
    }
  }

  async function runWithEnd(action: 'start' | 'set_end' | 'reopen_list', local: string, body: Record<string, unknown> = {}): Promise<boolean> {
    try {
      const iso = parseChicagoDeadline(local, 'end time')
      const endError = validateEndTime(iso)
      if (endError) throw new Error(endError)
      return await run(action, { ...body, ends_at: iso })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Choose the date and time the round ends.')
      return false
    }
  }

  async function startRound(event: FormEvent) {
    event.preventDefault()
    setStarting(true)
    if (await runWithEnd('start', endsAt)) setEndsAt('')
    setStarting(false)
  }

  async function addMeal(meal: Meal) {
    setAddingId(meal.id)
    await run('suggest', { meal_ids: [meal.id] })
    setAddingId(null)
  }

  if (!bundle) return <p>{error || 'Loading the round…'}</p>

  const round = bundle.round
  const potOpen = roundIsOpen(round, now)

  return (
    <section className="stack">
      <h1>Dinner round</h1>
      {error ? <p className="error error-sticky" role="alert">{error}</p> : null}

      {!round ? (
        isAdmin ? (
          <form className="card stack" onSubmit={(event) => void startRound(event)}>
            <h2>Start a round</h2>
            <p className="muted">Everyone can add meals to the Pot and vote until the round ends.</p>
            <label>Round ends (Central)
              <input type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} required />
            </label>
            <button type="submit" disabled={starting}>Start round</button>
          </form>
        ) : (
          <div className="card"><p>No round is open. The admin starts the next one.</p></div>
        )
      ) : (
        <>
          <div className="card">
            {potOpen ? (
              <>
                <p><strong>The Pot is open</strong> · {timeLeftLabel(round.vote_closes_at, now)}</p>
                <p className="muted">Ends {formatChicago(round.vote_closes_at)} Central. Add meals and vote until then.</p>
              </>
            ) : (
              <p><strong>The Pot is closed.</strong></p>
            )}
          </div>
          {potOpen ? (
            <PotDinners bundle={bundle} profileId={profile?.id} isAdmin={isAdmin} onOpenMeal={setOpenMealId} onAction={run} />
          ) : round.status === 'suggesting' ? (
            <div className="card"><p>Counting the votes. This takes up to a minute.</p></div>
          ) : (
            <RoundResults bundle={bundle} voterCount={voterCount} isAdmin={isAdmin} onOpenMeal={setOpenMealId} onAction={run} />
          )}
        </>
      )}

      {round && isAdmin ? (
        <RoundControls
          potOpen={round.status === 'suggesting'}
          onSetEnd={(local) => runWithEnd('set_end', local)}
          onAction={run}
        />
      ) : null}

      {chosen ? (
        <ChosenMeals
          key={chosen.round?.id}
          bundle={chosen}
          isAdmin={isAdmin}
          canPrint={canPrintList({ isAdmin, current: bundle, chosen })}
          canReopen={isAdmin && !round}
          onOpenMeal={setOpenMealId}
          onReopen={(local) => runWithEnd('reopen_list', local, { round_id: chosen.round?.id })}
          onAction={run}
          onError={setError}
        />
      ) : null}

      <HomeRecipes
        potOpen={potOpen}
        inPot={round ? mealIdsInPot(bundle) : []}
        addingId={addingId}
        onOpen={setOpenMealId}
        onAdd={(meal) => void addMeal(meal)}
      />

      {openMealId ? <MealDetailDialog mealId={openMealId} onClose={() => setOpenMealId(null)} /> : null}
    </section>
  )
}
