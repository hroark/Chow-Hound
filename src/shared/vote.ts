export type Score = 0 | 1 | 2

export type Ballot = {
  userId: string
  scores: Record<string, Score | undefined>
}

export type ScoreResult = {
  totals: Record<string, number>
  winners: string[]
  usedRandomTieBreak: boolean
  completeUserIds: string[]
}

export function isScore(value: unknown): value is Score {
  return value === 0 || value === 1 || value === 2
}

export function isCompleteBallot(
  candidateIds: string[],
  scores: Record<string, Score | undefined>,
): boolean {
  if (candidateIds.length === 0) return false
  return candidateIds.every((id) => isScore(scores[id]))
}

export function completeBallots(candidateIds: string[], ballots: Ballot[]): Ballot[] {
  return ballots.filter((ballot) => isCompleteBallot(candidateIds, ballot.scores))
}

export function shouldCloseSession(opts: {
  now: Date
  closesAt: Date
  activeUserIds: string[]
  completeUserIds: string[]
}): boolean {
  if (opts.now.getTime() >= opts.closesAt.getTime()) return true
  if (opts.activeUserIds.length === 0) return false
  const finished = new Set(opts.completeUserIds)
  return opts.activeUserIds.every((id) => finished.has(id))
}

/** Reminder is one hour before the admin-set close. If that is before open, remind at open. */
export function reminderInstant(opensAt: Date, closesAt: Date): Date {
  const oneHourBeforeClose = new Date(closesAt.getTime() - 60 * 60 * 1000)
  return oneHourBeforeClose.getTime() < opensAt.getTime() ? new Date(opensAt) : oneHourBeforeClose
}

export function shouldSendReminder(opts: {
  now: Date
  opensAt: Date
  closesAt: Date
  alreadySent: boolean
}): boolean {
  if (opts.alreadySent) return false
  if (opts.now.getTime() >= opts.closesAt.getTime()) return false
  return opts.now.getTime() >= reminderInstant(opts.opensAt, opts.closesAt).getTime()
}

export function scoreVote(opts: {
  candidateIds: string[]
  winnerCount: number
  ballots: Ballot[]
  rng?: () => number
}): ScoreResult {
  const complete = completeBallots(opts.candidateIds, opts.ballots)
  const totals: Record<string, number> = {}
  for (const id of opts.candidateIds) totals[id] = 0
  for (const ballot of complete) {
    for (const id of opts.candidateIds) {
      totals[id] += ballot.scores[id] ?? 0
    }
  }

  if (complete.length === 0) {
    return {
      totals,
      winners: [],
      usedRandomTieBreak: false,
      completeUserIds: [],
    }
  }

  const ranked = [...opts.candidateIds].sort((a, b) => {
    const diff = totals[b] - totals[a]
    return diff !== 0 ? diff : a.localeCompare(b)
  })
  const slots = Math.max(0, Math.min(opts.winnerCount, ranked.length))
  if (slots === 0) {
    return {
      totals,
      winners: [],
      usedRandomTieBreak: false,
      completeUserIds: complete.map((ballot) => ballot.userId),
    }
  }

  const cutoff = totals[ranked[slots - 1]]
  const definite = ranked.filter((id) => totals[id] > cutoff)
  const tied = ranked.filter((id) => totals[id] === cutoff)
  const remaining = slots - definite.length
  let usedRandomTieBreak = false
  let chosenTied = tied
  if (tied.length > remaining) {
    usedRandomTieBreak = true
    chosenTied = shuffle(tied, opts.rng ?? Math.random).slice(0, remaining)
  }

  return {
    totals,
    winners: [...definite, ...chosenTied],
    usedRandomTieBreak,
    completeUserIds: complete.map((ballot) => ballot.userId),
  }
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}
