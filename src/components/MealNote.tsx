import { noteUrl } from '../shared/menu.ts'

export function MealNote({ note }: { note: string | null }) {
  if (!note) return null
  const url = noteUrl(note)
  return (
    <div className="muted meal-note">
      {url ? <a href={url} target="_blank" rel="noreferrer">{note}</a> : note}
    </div>
  )
}
