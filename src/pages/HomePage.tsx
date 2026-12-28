import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ConfirmClearRound } from '../components/ConfirmClearRound.tsx'
import { HomeRecipes } from '../components/HomeRecipes.tsx'
import { MealDetailDialog } from '../components/MealDetailDialog.tsx'
import { PublishedMenus } from '../components/PublishedMenus.tsx'
import { RoundPlan } from '../components/RoundPlan.tsx'
import { RoundSuggest } from '../components/RoundSuggest.tsx'
import { RoundVote } from '../components/RoundVote.tsx'
import { useAuth } from '../auth/AuthProvider.tsx'
import { getSupabase, invokeFunction } from '../lib/supabase.ts'
import {
  formatDates,
  formatPlanDay,
  formatPlanDayCell,
  isResultsPlanningStatus,
  loadCurrentRound,
  loadPublishedMenus,
  selectedNightsLabel,
  stageLabel,
  togglePickedDate,
  upcomingChicagoDates,
  type RoundBundle,
} from '../lib/round.ts'
import { formatChicago } from '../shared/chicago.ts'
import { parseChicagoDeadline } from '../shared/deadline.ts'
import type { Meal } from '../lib/types.ts'

export function HomePage() {
  const { profile } = useAuth()
  const isCook = Boolean(profile?.is_admin)
  const [bundle, setBundle] = useState<RoundBundle | null>(null)
  const [menus, setMenus] = useState<RoundBundle[] | null>(null)
  const [voterCount, setVoterCount] = useState(0)
  const [dates, setDates] = useState<string[]>([])
  const planDays = upcomingChicagoDates()
  const [suggestCloses, setSuggestCloses] = useState('')
  const [voteCloses, setVoteCloses] = useState('')
  const [extendSuggest, setExtendSuggest] = useState('')
  const [extendVote, setExtendVote] = useState('')
  const [confirmingClear, setConfirmingClear] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [error, setError] = useState('')
  const [openMealId, setOpenMealId] = useState<string | null>(null)
  const [addingId, setAddingId] = useState<string | null>(null)

  const reportError = useCallback((message: string) => {
    setError(message)
  }, [])

  function closeMeal() {
    setOpenMealId(null)
  }

  async function load() {
    const [next, published, people] = await Promise.all([
      loadCurrentRound(),
      loadPublishedMenus(),
      getSupabase().from('profiles').select('id', { count: 'exact', head: true }).eq('is_active', true),
    ])
    setBundle(next)
    setMenus(published)
    setVoterCount(people.count ?? 0)
  }

  useEffect(() => { void load().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load the round.')) }, [])

  async function run(action: string, body: Record<string, unknown> = {}) {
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

  async function addMealToPot(meal: Meal) {
    setAddingId(meal.id)
    const ok = await run('suggest', { meal_ids: [meal.id], new_names: [] })
    setAddingId(null)
    return ok
  }

  async function startRound(event: FormEvent) {
    event.preventDefault()
    if (dates.length === 0) {
      setError('Choose the dates to plan.')
      return
    }
    try {
      const started = await run('start', {
        dates,
        suggest_closes_at: parseChicagoDeadline(suggestCloses, 'suggestion deadline'),
        vote_closes_at: parseChicagoDeadline(voteCloses, 'voting deadline'),
      })
      if (!started) return
      setDates([])
      setSuggestCloses('')
      setVoteCloses('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the round.')
    }
  }

  async function clearRound() {
    setClearing(true)
    const ok = await run('clear_round')
    setClearing(false)
    if (ok) setConfirmingClear(false)
  }

  function extend(kind: 'suggest' | 'vote') {
    try {
      if (kind === 'suggest') {
        void run('extend_suggest', { suggest_closes_at: parseChicagoDeadline(extendSuggest, 'suggestion deadline') })
      } else {
        void run('extend_vote', { vote_closes_at: parseChicagoDeadline(extendVote, 'voting deadline') })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not extend the deadline.')
    }
  }

  if (!bundle || !menus) return <p>{error || 'Loading the round…'}</p>

  const round = bundle.round
  const canStart = !round
  const planning = isResultsPlanningStatus(round?.status)
  const potOpen = round?.status === 'suggesting'

  return (
    <section className="stack">
      <h1>Dinner round</h1>
      {error ? <p className="error">{error}</p> : null}

      {round ? (
        <>
          <div className="card stack">
            <p><strong>Dates:</strong> {formatDates(bundle.dates)}</p>
            <p><strong>Stage:</strong> {stageLabel(round.status)}</p>
            {round.status === 'suggesting' ? <p><strong>Deadline:</strong> Suggestions close {formatChicago(round.suggest_closes_at)} Central. Thumbs stay open until voting closes {formatChicago(round.vote_closes_at)} Central.</p> : null}
            {round.status === 'voting' ? <p><strong>Deadline:</strong> Voting closes {formatChicago(round.vote_closes_at)} Central</p> : null}
          </div>
          {round.status === 'suggesting' ? (
            <RoundSuggest
              bundle={bundle}
              profileId={profile?.id}
              isCook={isCook}
              onOpenMeal={setOpenMealId}
              onReload={load}
              onError={reportError}
            />
          ) : null}
          {round.status === 'voting' ? (
            <RoundVote
              bundle={bundle}
              profileId={profile?.id}
              isCook={isCook}
              onOpenMeal={setOpenMealId}
              onReload={load}
              onError={reportError}
            />
          ) : null}
          {planning ? (
            <RoundPlan
              bundle={bundle}
              voterCount={voterCount}
              isCook={isCook}
              onOpenMeal={setOpenMealId}
              onReload={load}
              onError={reportError}
            />
          ) : null}
          {isCook && (round.status === 'suggesting' || round.status === 'empty' || round.status === 'voting') ? (
            <details className="card cook-controls">
              <summary>Cook controls</summary>
              <div className="stack">
                {round.status === 'suggesting' || round.status === 'empty' ? (
                  <>
                    <label>New suggestion deadline
                      <input type="datetime-local" value={extendSuggest} onChange={(e) => setExtendSuggest(e.target.value)} />
                    </label>
                    <button type="button" className="secondary" onClick={() => extend('suggest')}>Extend suggestion deadline</button>
                  </>
                ) : null}
                {round.status === 'suggesting' ? (
                  <button type="button" onClick={() => void run('close_suggest')}>Close suggestions now</button>
                ) : null}
                {round.status === 'voting' ? (
                  <>
                    <label>New voting deadline
                      <input type="datetime-local" value={extendVote} onChange={(e) => setExtendVote(e.target.value)} />
                    </label>
                    <button type="button" className="secondary" onClick={() => extend('vote')}>Extend voting deadline</button>
                    <button type="button" onClick={() => void run('close_vote')}>Close voting now</button>
                  </>
                ) : null}
              </div>
            </details>
          ) : null}
          {isCook ? (
            <div className="card stack">
              <h2>Start over</h2>
              <p className="muted">Clear this round at any stage, then start a new one. Recipes and published menus stay.</p>
              {confirmingClear ? (
                <ConfirmClearRound
                  busy={clearing}
                  onConfirm={() => void clearRound()}
                  onCancel={() => setConfirmingClear(false)}
                />
              ) : (
                <button type="button" className="warning" onClick={() => setConfirmingClear(true)}>Clear round</button>
              )}
            </div>
          ) : null}
        </>
      ) : isCook && canStart ? (
        <form className="card stack" onSubmit={(event) => void startRound(event)}>
          <h2>Start a round</h2>
          <p className="muted">Tap a night to plan it. Tap again to remove it.</p>
          <h3>Which nights need dinner? (next 2 weeks)</h3>
          <div className="date-picks">
            {planDays.map((date) => {
              const cell = formatPlanDayCell(date)
              return (
                <button
                  type="button"
                  key={date}
                  className={dates.includes(date) ? 'picked' : 'secondary'}
                  aria-pressed={dates.includes(date)}
                  aria-label={formatPlanDay(date)}
                  onClick={() => setDates((current) => togglePickedDate(current, date))}
                >
                  <span>{cell.weekday}</span>
                  <span>{cell.day}</span>
                </button>
              )
            })}
          </div>
          <p className="muted">{selectedNightsLabel(dates.length)}</p>
          {dates.length === 0 ? <p className="muted">Choose each night to plan.</p> : null}
          <label>Suggestion deadline
            <input type="datetime-local" value={suggestCloses} onChange={(e) => setSuggestCloses(e.target.value)} />
          </label>
          <label>Voting deadline
            <input type="datetime-local" value={voteCloses} onChange={(e) => setVoteCloses(e.target.value)} />
          </label>
          <button type="submit">Start round</button>
        </form>
      ) : (
        <div className="card stack">
          <p><strong>Dates:</strong> None yet</p>
          <p><strong>Stage:</strong> {stageLabel(undefined)}</p>
          <p className="muted">Waiting for the cook to start a round.</p>
        </div>
      )}

      <PublishedMenus menus={menus} isCook={isCook} onOpenMeal={setOpenMealId} onReload={load} onError={reportError} />

      <HomeRecipes
        canAdd={potOpen}
        addingId={addingId}
        onOpen={setOpenMealId}
        onAdd={(meal) => void addMealToPot(meal)}
      />

      {openMealId ? <MealDetailDialog mealId={openMealId} onClose={closeMeal} /> : null}
    </section>
  )
}
