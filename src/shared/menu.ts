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
