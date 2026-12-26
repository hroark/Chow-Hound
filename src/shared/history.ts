import { addDaysYmd, chicagoYmd } from './chicago.ts'

export type HistoryRow = {
  id: string
  meal_id: string
  meal_name: string
  cooked_on: string
  recorded_by: string
}

/** Last 30 America/Chicago calendar days, including today. Older rows stay stored. */
export function historyWindowStart(todayChicago: string = chicagoYmd()): string {
  return addDaysYmd(todayChicago, -29)
}

export function isInLast30Days(cookedOn: string, todayChicago: string = chicagoYmd()): boolean {
  return cookedOn >= historyWindowStart(todayChicago) && cookedOn <= todayChicago
}

export function filterHistoryLast30Days<T extends { cooked_on: string }>(
  rows: T[],
  todayChicago: string = chicagoYmd(),
): T[] {
  return rows.filter((row) => isInLast30Days(row.cooked_on, todayChicago))
}
