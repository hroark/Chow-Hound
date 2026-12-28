import { CLEAR_PUBLISHED_MENU_CONFIRM } from '../shared/menu.ts'

export function ConfirmClearPublishedMenu({
  onConfirm,
  onCancel,
}: {
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <div className="stack">
      <p>{CLEAR_PUBLISHED_MENU_CONFIRM}</p>
      <div className="row">
        <button type="button" className="danger" onClick={onConfirm}>Clear list</button>
        <button type="button" className="secondary" onClick={onCancel}>Keep list</button>
      </div>
    </div>
  )
}
