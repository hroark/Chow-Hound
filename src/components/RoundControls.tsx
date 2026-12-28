import { useState, type FormEvent } from 'react'
import { ConfirmClearRound } from './ConfirmClearRound.tsx'

/** Admin only: close the Pot now, move its end time, or start over. */
export function RoundControls({
  potOpen,
  onSetEnd,
  onAction,
}: {
  potOpen: boolean
  onSetEnd: (local: string) => Promise<boolean>
  onAction: (action: string, body?: Record<string, unknown>) => Promise<boolean>
}) {
  const [endsAt, setEndsAt] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmingClear, setConfirmingClear] = useState(false)

  async function whileBusy(work: () => Promise<boolean>) {
    setBusy(true)
    const ok = await work()
    setBusy(false)
    return ok
  }

  async function saveEnd(event: FormEvent) {
    event.preventDefault()
    if (await whileBusy(() => onSetEnd(endsAt))) setEndsAt('')
  }

  return (
    <div className="card stack">
      <h2>Admin controls</h2>
      {potOpen ? (
        <button type="button" disabled={busy} onClick={() => void whileBusy(() => onAction('close_pot'))}>Close the Pot now</button>
      ) : null}
      <form className="stack" onSubmit={(event) => void saveEnd(event)}>
        <label>New end time (Central)
          <input type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} />
        </label>
        <button type="submit" className="secondary" disabled={busy || !endsAt}>{potOpen ? 'Change end time' : 'Reopen the Pot'}</button>
      </form>
      {confirmingClear ? (
        <ConfirmClearRound
          busy={busy}
          onConfirm={() => void whileBusy(() => onAction('clear_round'))}
          onCancel={() => setConfirmingClear(false)}
        />
      ) : (
        <button type="button" className="warning" onClick={() => setConfirmingClear(true)}>Clear round</button>
      )}
    </div>
  )
}
