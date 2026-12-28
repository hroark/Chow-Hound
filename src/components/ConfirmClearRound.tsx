import { CLEAR_ROUND_CONFIRM } from '../shared/menu.ts'

export function ConfirmClearRound({
  busy,
  onConfirm,
  onCancel,
}: {
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <div className="stack">
      <p>{CLEAR_ROUND_CONFIRM}</p>
      <div className="row">
        <button type="button" className="danger" disabled={busy} onClick={onConfirm}>Clear round</button>
        <button type="button" className="secondary" disabled={busy} onClick={onCancel}>Keep round</button>
      </div>
    </div>
  )
}
