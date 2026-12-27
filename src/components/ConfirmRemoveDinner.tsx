import { POT_REMOVE_CONFIRM } from '../lib/round.ts'

export function ConfirmRemoveDinner({
  dinnerName,
  onConfirm,
  onCancel,
}: {
  dinnerName: string
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <div className="stack">
      <p>{POT_REMOVE_CONFIRM}</p>
      <p className="muted">{dinnerName}</p>
      <div className="row">
        <button type="button" className="danger" onClick={onConfirm}>Remove dinner</button>
        <button type="button" className="secondary" onClick={onCancel}>Keep dinner</button>
      </div>
    </div>
  )
}
