import { chicagoLocalToUtcIso } from './chicago.ts'

export function parseChicagoDeadline(local: string, label: string): string {
  const value = local.trim()
  if (!value) throw new Error(`Set the ${label}.`)
  try {
    return chicagoLocalToUtcIso(value)
  } catch {
    throw new Error(`Use a valid ${label} in America/Chicago.`)
  }
}
