import { useState, type FormEvent } from 'react'

/** Admin only: put a closed Pot back up for voting, with the meals and votes it already has. */
export function ReopenPot({
  hint,
  onReopen,
  onCancel,
}: {
  hint: string
  onReopen: (local: string) => Promise<boolean>
  onCancel?: () => void
}) {
  const [endsAt, setEndsAt] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    await onReopen(endsAt)
    setBusy(false)
  }

  return (
    <form className="stack" onSubmit={(event) => void submit(event)}>
      <p className="muted">{hint}</p>
      <label>New end time (Central)
        <input type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} />
      </label>
      <div className="row">
        <button type="submit" disabled={busy || !endsAt}>Reopen the Pot</button>
        {onCancel ? <button type="button" className="secondary" disabled={busy} onClick={onCancel}>Keep list</button> : null}
      </div>
    </form>
  )
}
