export type Thumb = -1 | 1

export type DinnerVote = {
  dinnerId: string
  userId: string
  score: Thumb
}

export type DinnerScore = {
  dinnerId: string
  score: number
  up: number
  down: number
  none: number
}

export type RankedDinner = DinnerScore & {
  displayName: string
}

export function isThumb(value: unknown): value is Thumb {
  return value === -1 || value === 1
}

export function dinnerDishKey(mealIds: string[]): string {
  return [...new Set(mealIds)].sort().join(',')
}

export function dinnerDisplayName(dishNames: string[]): string {
  return dishNames.map((name) => name.trim()).filter(Boolean).join(' + ')
}

/** Reminder is one hour before the voting deadline. If that is before voting opened, remind at open. */
export function reminderInstant(votingOpenedAt: Date, voteClosesAt: Date): Date {
  const oneHourBeforeClose = new Date(voteClosesAt.getTime() - 60 * 60 * 1000)
  return oneHourBeforeClose.getTime() < votingOpenedAt.getTime()
    ? new Date(votingOpenedAt)
    : oneHourBeforeClose
}

export function shouldSendReminder(opts: {
  now: Date
  votingOpenedAt: Date
  voteClosesAt: Date
  alreadySent: boolean
}): boolean {
  if (opts.alreadySent) return false
  if (opts.now.getTime() >= opts.voteClosesAt.getTime()) return false
  return opts.now.getTime() >= reminderInstant(opts.votingOpenedAt, opts.voteClosesAt).getTime()
}

export function shouldCloseSuggestions(opts: { now: Date; suggestClosesAt: Date }): boolean {
  return opts.now.getTime() >= opts.suggestClosesAt.getTime()
}

/** Voting stays open until the deadline, even if every person has voted. */
export function shouldCloseVoting(opts: { now: Date; voteClosesAt: Date }): boolean {
  return opts.now.getTime() >= opts.voteClosesAt.getTime()
}

export function canAcceptVote(opts: { now: Date; voteClosesAt: Date; status: string }): boolean {
  return (opts.status === 'suggesting' || opts.status === 'voting') && opts.now.getTime() < opts.voteClosesAt.getTime()
}

export function canAcceptSuggestion(opts: { now: Date; suggestClosesAt: Date; status: string }): boolean {
  return opts.status === 'suggesting' && opts.now.getTime() < opts.suggestClosesAt.getTime()
}

export function scoreDinners(opts: {
  dinnerIds: string[]
  voterCount: number
  votes: DinnerVote[]
}): DinnerScore[] {
  const totals = new Map<string, DinnerScore>()
  for (const dinnerId of opts.dinnerIds) {
    totals.set(dinnerId, { dinnerId, score: 0, up: 0, down: 0, none: 0 })
  }
  for (const vote of opts.votes) {
    const row = totals.get(vote.dinnerId)
    if (!row || !isThumb(vote.score)) continue
    row.score += vote.score
    if (vote.score === 1) row.up += 1
    else row.down += 1
  }
  const voters = Math.max(0, opts.voterCount)
  return opts.dinnerIds.map((dinnerId) => {
    const row = totals.get(dinnerId)!
    row.none = Math.max(0, voters - row.up - row.down)
    return row
  })
}

export function rankDinners(
  scores: DinnerScore[],
  names: Record<string, string>,
): RankedDinner[] {
  return scores
    .map((row) => ({ ...row, displayName: names[row.dinnerId] ?? 'Dinner' }))
    .sort((a, b) => {
      const diff = b.score - a.score
      if (diff !== 0) return diff
      return a.displayName.localeCompare(b.displayName)
    })
}

export function votedDinnerCount(dinnerIds: string[], votedIds: Iterable<string>): number {
  const voted = new Set(votedIds)
  return dinnerIds.filter((id) => voted.has(id)).length
}

export function hasFinishedVoting(dinnerIds: string[], votedIds: Iterable<string>): boolean {
  if (dinnerIds.length === 0) return false
  return votedDinnerCount(dinnerIds, votedIds) === dinnerIds.length
}
