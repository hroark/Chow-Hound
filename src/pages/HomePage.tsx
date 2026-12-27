import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider.tsx'
import { invokeFunction } from '../lib/supabase.ts'
import { formatDates, loadCurrentRound, loadPublishedMenus, myVoteProgress, stageLabel, type RoundBundle } from '../lib/round.ts'
import { formatChicago } from '../shared/chicago.ts'
import { parseChicagoDeadline } from '../shared/deadline.ts'

export function HomePage() {
  const { profile } = useAuth()
  const isCook = Boolean(profile?.is_admin)
  const [bundle, setBundle] = useState<RoundBundle | null>(null)
  const [menus, setMenus] = useState<RoundBundle[] | null>(null)
  const [dateDraft, setDateDraft] = useState('')
  const [dates, setDates] = useState<string[]>([])
  const [suggestCloses, setSuggestCloses] = useState('')
  const [voteCloses, setVoteCloses] = useState('')
  const [extendSuggest, setExtendSuggest] = useState('')
  const [extendVote, setExtendVote] = useState('')
  const [error, setError] = useState('')

  async function load() {
    const [next, published] = await Promise.all([loadCurrentRound(), loadPublishedMenus()])
    setBundle(next)
    setMenus(published)
  }

  useEffect(() => { void load().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load the round.')) }, [])

  async function run(action: string, body: Record<string, unknown> = {}) {
    setError('')
    try {
      await invokeFunction('dinner-round', { action, round_id: bundle?.round?.id, ...body })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the round.')
    }
  }

  async function startRound(event: FormEvent) {
    event.preventDefault()
    if (dates.length === 0) {
      setError('Choose the dates to plan.')
      return
    }
    try {
      await run('start', {
        dates,
        suggest_closes_at: parseChicagoDeadline(suggestCloses, 'suggestion deadline'),
        vote_closes_at: parseChicagoDeadline(voteCloses, 'voting deadline'),
      })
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
  const progress = myVoteProgress(bundle, profile?.id)
  const canStart = !round

  return (
    <section className="stack">
      <h1>Dinner round</h1>
      {error ? <p className="error">{error}</p> : null}

      {menus.map((menu) => (
        <div className="card stack" key={menu.round?.id}>
          <h2>Published menu</h2>
          <p>{formatDates(menu.dates)}</p>
          <Link className="button main-action" to="/menu">View the menu</Link>
        </div>
      ))}

      <div className="card stack">
        <p><strong>Dates:</strong> {round ? formatDates(bundle.dates) : 'None yet'}</p>
        <p><strong>Stage:</strong> {stageLabel(round?.status)}</p>
        {round?.status === 'suggesting' ? <p><strong>Deadline:</strong> Suggestions close {formatChicago(round.suggest_closes_at)} Central</p> : null}
        {round?.status === 'voting' ? <p><strong>Deadline:</strong> Voting closes {formatChicago(round.vote_closes_at)} Central</p> : null}
        {round?.status === 'empty' ? <p>Nothing was suggested. The cook can extend the deadline or plan the menu directly.</p> : null}
        {round?.status === 'planning' && !isCook ? <p>The cook is planning the menu.</p> : null}

        {round?.status === 'suggesting' ? <Link className="button main-action" to="/suggest">Suggest a dinner</Link> : null}
        {round?.status === 'voting' ? (
          <Link className="button main-action" to="/vote">Vote now ({progress.voted} of {progress.total} voted)</Link>
        ) : null}
        {round?.status === 'results' ? <Link className="button main-action" to="/results">See results</Link> : null}
        {round?.status === 'planning' && isCook ? <Link className="button main-action" to="/plan">Plan the menu</Link> : null}
        {!round && menus.length === 0 ? <p className="muted">{isCook ? 'Start a round to plan upcoming dinners.' : 'Waiting for the cook to start a round.'}</p> : null}
      </div>

      {isCook && canStart ? (
        <form className="card stack" onSubmit={(event) => void startRound(event)}>
          <h2>Start a round</h2>
          <label>Add a date
            <input type="date" value={dateDraft} onChange={(e) => setDateDraft(e.target.value)} />
          </label>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              if (!dateDraft || dates.includes(dateDraft)) return
              setDates((current) => [...current, dateDraft].sort())
              setDateDraft('')
            }}
          >
            Add date
          </button>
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

      {isCook && round ? (
        <div className="card stack">
          <h2>Cook controls</h2>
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
          {round.status === 'empty' || round.status === 'results' ? (
            <button type="button" onClick={() => void run('start_plan')}>Plan the menu</button>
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
          {round.status === 'planning' ? <Link to="/plan">Open the planning screen</Link> : null}
          {round.status === 'results' ? <Link to="/results">See results</Link> : null}
        </div>
      ) : null}
    </section>
  )
}
