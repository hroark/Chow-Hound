import { describe, expect, it } from 'vitest'
import { filterHistoryLast30Days, historyWindowStart, isInLast30Days } from '../src/shared/history.ts'

describe('history screen limited to 30 days', () => {
  const today = '2026-12-26'

  it('includes today and the previous 29 America/Chicago dates', () => {
    expect(historyWindowStart(today)).toBe('2026-11-27')
    expect(isInLast30Days('2026-12-26', today)).toBe(true)
    expect(isInLast30Days('2026-11-27', today)).toBe(true)
  })

  it('hides older rows from the history screen while leaving them stored', () => {
    const stored = [
      { id: '1', cooked_on: '2026-12-26', meal_name: 'Today stew' },
      { id: '2', cooked_on: '2026-11-27', meal_name: 'Window edge' },
      { id: '3', cooked_on: '2026-11-26', meal_name: 'Older chili' },
      { id: '4', cooked_on: '2025-01-01', meal_name: 'Last year' },
    ]
    const shown = filterHistoryLast30Days(stored, today)
    expect(shown.map((row) => row.id)).toEqual(['1', '2'])
    expect(stored).toHaveLength(4)
  })
})
