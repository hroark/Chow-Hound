export const HOUSEHOLD_TIME_ZONE = 'America/Chicago'

export function chicagoYmd(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: HOUSEHOLD_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

export function addDaysYmd(ymd: string, days: number): string {
  const [year, month, day] = ymd.split('-').map(Number)
  const shifted = new Date(Date.UTC(year, month - 1, day + days))
  const yyyy = shifted.getUTCFullYear()
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(shifted.getUTCDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

/** Interpret a datetime-local value as America/Chicago wall time and return UTC ISO. */
export function chicagoLocalToUtcIso(local: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local)
  if (!match) {
    throw new Error('Use a date and time in America/Chicago.')
  }
  const [, y, m, d, hh, mm] = match
  const utcGuess = Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0)
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: HOUSEHOLD_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  const parts = Object.fromEntries(
    formatter.formatToParts(new Date(utcGuess)).map((part) => [part.type, part.value]),
  )
  const asChicago = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    0,
  )
  const offset = asChicago - utcGuess
  return new Date(utcGuess - offset).toISOString()
}

export function formatChicago(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: HOUSEHOLD_TIME_ZONE,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
}

/** Such as 12/30/2026. */
export function formatChicagoShortDate(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: HOUSEHOLD_TIME_ZONE,
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(iso))
}
