export function parseIsoDurationMinutes(iso: string | null, humanSpan: string): number | null {
  const human = humanSpan.trim()
  if (!iso || iso === 'PT0S') {
    return human ? parseHumanMinutes(human) : null
  }
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso)
  if (!match) return human ? parseHumanMinutes(human) : null
  const hours = Number(match[1] ?? 0)
  const minutes = Number(match[2] ?? 0)
  const seconds = Number(match[3] ?? 0)
  const total = hours * 60 + minutes + (seconds >= 30 ? 1 : 0)
  return total === 0 && !human ? null : total
}

function parseHumanMinutes(human: string): number | null {
  const hours = /(\d+)\s*hour/.exec(human)
  const mins = /(\d+)\s*min/.exec(human)
  if (!hours && !mins) return null
  return Number(hours?.[1] ?? 0) * 60 + Number(mins?.[1] ?? 0)
}
