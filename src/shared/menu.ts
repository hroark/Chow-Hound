export const CLEAR_PUBLISHED_MENU_CONFIRM =
  'Clear this whole list? Nobody will see it on Home anymore.'

export const CLEAR_ROUND_CONFIRM =
  'Clear this whole round? Its meals and votes are deleted for everyone. This cannot be undone.'

export function validateEndTime(value: string | undefined, now: Date = new Date()): string | null {
  const endsAt = new Date(value ?? '')
  if (Number.isNaN(endsAt.getTime())) return 'Choose the date and time the round ends.'
  if (endsAt.getTime() <= now.getTime()) return 'The end time must be in the future.'
  return null
}

/** While the Pot is open, members can take back their own meals. The admin can remove any meal at any stage. */
export function validateRemoveDinner(opts: {
  isAdmin: boolean
  isMine: boolean
  potOpen: boolean
}): string | null {
  if (opts.isAdmin) return null
  if (!opts.isMine) return 'Only the person who added this meal, or the admin, can remove it.'
  if (!opts.potOpen) return 'The Pot is closed. Only the admin can remove meals now.'
  return null
}

export function validateClearRound(opts: {
  isCook: boolean
  status: string | undefined
}): string | null {
  if (!opts.isCook) return 'Only the admin can clear a round.'
  if (!opts.status) return 'No dinner round is in progress.'
  if (opts.status === 'published') return 'This list is already shared. Clear it from the shared list instead.'
  return null
}

/** Only the newest shared list can go back to voting, and only while no other round is using the Pot. */
export function validateReopenList(opts: {
  status: string
  isNewest: boolean
  roundInProgress: boolean
}): string | null {
  if (opts.status !== 'published') return 'That list has not been shared.'
  if (opts.roundInProgress) return 'A round is already in progress. Finish or clear it before reopening this list.'
  if (!opts.isNewest) return 'Only the newest shared list can be reopened.'
  return null
}

export const FREE_FORM_NAME_MAX = 120
export const FREE_FORM_NOTE_MAX = 500

export type FreeFormMeal = { name: string; note: string | null }

/** A meal typed by hand: a name, and an optional note such as a cookbook or website. */
export function cleanFreeFormMeal(name: unknown, note: unknown): FreeFormMeal {
  return {
    name: typeof name === 'string' ? name.replace(/\s+/g, ' ').trim() : '',
    note: typeof note === 'string' && note.trim() ? note.trim() : null,
  }
}

export function validateFreeFormMeal(meal: FreeFormMeal): string | null {
  if (!meal.name) return 'Type a meal name.'
  if (meal.name.length > FREE_FORM_NAME_MAX) return `Keep the meal name under ${FREE_FORM_NAME_MAX + 1} characters.`
  if (meal.note && meal.note.length > FREE_FORM_NOTE_MAX) return `Keep the note under ${FREE_FORM_NOTE_MAX + 1} characters.`
  return null
}

/** Returns the note as a link only when the whole note is a web address. */
export function noteUrl(note: string | null): string | null {
  if (!note || !/^https?:\/\/\S+$/i.test(note)) return null
  try {
    return new URL(note).href
  } catch {
    return null
  }
}
