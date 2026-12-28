export const HOUSEHOLD_TIME_ZONE = 'America/Chicago'

export type PublishedNightKind = 'dinner' | 'leftovers' | 'eating_out' | 'no_plan'

export type PublishedNightChange = {
  planned_on: string
  kind: PublishedNightKind
  dinner_id?: string | null
}

export type PublishedNight = {
  planned_on: string
  kind: PublishedNightKind | null
  dinner_id: string | null
}

export const CLEAR_PUBLISHED_MENU_CONFIRM =
  'Clear this whole published menu? Members will no longer see it on Home.'

export const CLEAR_ROUND_CONFIRM =
  'Clear this whole round? Its dates, suggested dinners, votes, and night choices are deleted for everyone. This cannot be undone.'

export const PUBLISHED_NIGHT_KINDS: PublishedNightKind[] = [
  'dinner',
  'leftovers',
  'eating_out',
  'no_plan',
]

export function chicagoTodayYmd(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: HOUSEHOLD_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function isFuturePublishedNight(plannedOn: string, todayChicago: string): boolean {
  return plannedOn > todayChicago
}

export function publishedNightLockLabel(plannedOn: string, todayChicago: string): string | null {
  if (plannedOn === todayChicago) return 'Today stays locked.'
  if (plannedOn < todayChicago) return 'Past nights stay locked.'
  return null
}

export function canCookEditPublishedNight(opts: {
  isCook: boolean
  status: string | undefined
  plannedOn: string
  todayChicago: string
}): boolean {
  return Boolean(
    opts.isCook
    && opts.status === 'published'
    && opts.todayChicago
    && isFuturePublishedNight(opts.plannedOn, opts.todayChicago),
  )
}

export function isPublishedNightKind(value: unknown): value is PublishedNightKind {
  return typeof value === 'string' && PUBLISHED_NIGHT_KINDS.includes(value as PublishedNightKind)
}

export function validatePublishedMenuActor(opts: {
  isCook: boolean
  status: string | undefined
}): string | null {
  if (!opts.isCook) return 'Only the cook can change a published menu.'
  if (opts.status !== 'published') return 'Only a published menu can be changed.'
  return null
}

export function validateClearRound(opts: {
  isCook: boolean
  status: string | undefined
}): string | null {
  if (!opts.isCook) return 'Only the cook can clear a round.'
  if (!opts.status) return 'No dinner round is in progress.'
  if (opts.status === 'published') return 'This menu is already published. Clear it from the published menu instead.'
  return null
}

export function validatePublishedNightChanges(opts: {
  isCook: boolean
  status: string | undefined
  todayChicago: string
  roundDates: string[]
  changes: PublishedNightChange[]
}): string | null {
  const actorError = validatePublishedMenuActor(opts)
  if (actorError) return actorError
  if (opts.changes.length === 0) return 'Change at least one future night before republishing.'

  const seen = new Set<string>()
  for (const change of opts.changes) {
    const plannedOn = change.planned_on?.trim() ?? ''
    if (!plannedOn || !opts.roundDates.includes(plannedOn)) return 'That night is not on this menu.'
    if (!isFuturePublishedNight(plannedOn, opts.todayChicago)) return 'Today and past nights stay locked.'
    if (seen.has(plannedOn)) return 'Change each night only once.'
    seen.add(plannedOn)
    if (!isPublishedNightKind(change.kind)) {
      return 'Choose a dinner, Leftovers, Eating out, or No plan.'
    }
    if (change.kind === 'dinner' && !change.dinner_id) return 'Choose a dinner for that night.'
    if (change.kind !== 'dinner' && change.dinner_id) return 'That night label cannot keep a dinner.'
  }
  return null
}

export function applyPublishedNightChanges(
  nights: PublishedNight[],
  changes: PublishedNightChange[],
): PublishedNight[] {
  const byDate = new Map(changes.map((change) => [change.planned_on, change]))
  return nights.map((night) => {
    const change = byDate.get(night.planned_on)
    if (!change) return night
    return {
      planned_on: night.planned_on,
      kind: change.kind,
      dinner_id: change.kind === 'dinner' ? change.dinner_id ?? null : null,
    }
  })
}

export function nightSelectValue(kind: PublishedNightKind | null, dinnerId: string | null): string {
  if (kind === 'dinner') return dinnerId ?? ''
  return kind ?? ''
}

export function nightChangeFromSelect(plannedOn: string, value: string): PublishedNightChange | null {
  if (value === 'leftovers' || value === 'eating_out' || value === 'no_plan') {
    return { planned_on: plannedOn, kind: value }
  }
  if (value) return { planned_on: plannedOn, kind: 'dinner', dinner_id: value }
  return null
}
