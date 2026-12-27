import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { PublishedMenus } from '../components/PublishedMenus.tsx'
import { RoundPlan } from '../components/RoundPlan.tsx'
import { RoundSuggest } from '../components/RoundSuggest.tsx'
import { RoundVote } from '../components/RoundVote.tsx'
import { useAuth } from '../auth/AuthProvider.tsx'
import { getSupabase, invokeFunction } from '../lib/supabase.ts'
import {
  addPickedDate,
  formatDates,
  isResultsPlanningStatus,
  loadCurrentRound,
  loadPublishedMenus,
  stageLabel,
  type RoundBundle,
} from '../lib/round.ts'
import { formatChicago } from '../shared/chicago.ts'
import { parseChicagoDeadline } from '../shared/deadline.ts'

export function HomePage() {
  const { profile } = useAuth()
  const isCook = Boolean(profile?.is_admin)
  const [bundle, setBundle] = useState<RoundBundle | null>(null)
  const [menus, setMenus] = useState<RoundBundle[] | null>(null)
  const [voterCount, setVoterCount] = useState(0)
  const [dateDraft, setDateDraft] = useState('')
  const [dates, setDates] = useState<string[]>([])
  const [suggestCloses, setSuggestCloses] = useState('')
  const [voteCloses, setVoteCloses] = useState('')
  const [extendSuggest, setExtendSuggest] = useState('')
  const [extendVote, setExtendVote] = useState('')
  const [error, setError] = useState('')

  const reportError = useCallback((message: string) => {
    setError(message)
  }, [])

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
      setDateDraft('')
      setSuggestCloses('')
      setVoteCloses('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the round.')
    }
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

  return (
    <section className="stack">
      <h1>Dinner round</h1>
      {error ? <p className="error">{error}</p> : null}

      <PublishedMenus menus={menus} onError={reportError} />

      <div className="card stack">
        <p><strong>Dates:</strong> {round ? formatDates(bundle.dates) : 'None yet'}</p>
        <p><strong>Stage:</strong> {stageLabel(round?.status)}</p>
        {round?.status === 'suggesting' ? <p><strong>Deadline:</strong> Suggestions close {formatChicago(round.suggest_closes_at)} Central</p> : null}
        {round?.status === 'voting' ? <p><strong>Deadline:</strong> Voting closes {formatChicago(round.vote_closes_at)} Central</p> : null}
        {!round && menus.length === 0 ? <p className="muted">{isCook ? 'Start a round to plan upcoming dinners.' : 'Waiting for the cook to start a round.'}</p> : null}
      </div>

      {round?.status === 'suggesting' ? (
        <RoundSuggest
          bundle={bundle}
          profileId={profile?.id}
          isCook={isCook}
          onReload={load}
          onError={reportError}
        />
      ) : null}
      {round?.status === 'voting' ? (
        <RoundVote
          bundle={bundle}
          profileId={profile?.id}
          isCook={isCook}
          onReload={load}
          onError={reportError}
        />
      ) : null}
      {planning ? (
        <RoundPlan
          bundle={bundle}
          voterCount={voterCount}
          isCook={isCook}
          onReload={load}
          onError={reportError}
        />
      ) : null}

      {isCook && canStart ? (
        <form className="card stack" onSubmit={(event) => void startRound(event)}>
          <h2>Start a round</h2>
          <label>Pick a date
            <input
              type="date"
              value={dateDraft}
              onChange={(e) => {
                const picked = e.target.value
                setDates((current) => addPickedDate(current, picked))
                setDateDraft('')
              }}
            />
          </label>
          {dates.length === 0 ? <p className="muted">Choose each night to plan.</p> : dates.map((date) => (
            <div className="row" key={date}>
              <span>{date}</span>
              <button type="button" className="secondary" onClick={() => setDates((current) => current.filter((item) => item !== date))}>Remove</button>
            </div>
          ))}
          <label>Suggestion deadline
            <input type="datetime-local" value={suggestCloses} onChange={(e) => setSuggestCloses(e.target.value)} />
          </label>
          <label>Voting deadline
            <input type="datetime-local" value={voteCloses} onChange={(e) => setVoteCloses(e.target.value)} />
          </label>
          <button type="submit">Start round</button>
        </form>
      ) : null}

      {isCook && round && (round.status === 'suggesting' || round.status === 'empty' || round.status === 'voting') ? (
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
    </section>
  )
}
