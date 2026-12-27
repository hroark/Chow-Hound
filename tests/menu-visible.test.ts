import { describe, expect, it } from 'vitest'
import { cookedLabel } from '../src/lib/pages.ts'
import { menuStillVisible } from '../src/lib/round.ts'

describe('published menu visibility', () => {
  it('stays visible through the last planned date', () => {
    expect(menuStillVisible(['2026-12-28', '2026-12-30'], '2026-12-30')).toBe(true)
    expect(menuStillVisible(['2026-12-28', '2026-12-30'], '2026-12-29')).toBe(true)
  })

  it('hides after the last planned date', () => {
    expect(menuStillVisible(['2026-12-28', '2026-12-30'], '2026-12-31')).toBe(false)
    expect(menuStillVisible([], '2026-12-30')).toBe(false)
  })
})

describe('cooked tally label', () => {
  it('counts all records, including zero', () => {
    expect(cookedLabel(0)).toBe('Cooked 0 times')
    expect(cookedLabel(1)).toBe('Cooked 1 time')
    expect(cookedLabel(4)).toBe('Cooked 4 times')
  })
})
