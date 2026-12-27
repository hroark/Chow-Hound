import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  applyPublishedNightChanges,
  canCookEditPublishedNight,
  chicagoTodayYmd,
  CLEAR_PUBLISHED_MENU_CONFIRM,
  isFuturePublishedNight,
  nightChangeFromSelect,
  publishedNightLockLabel,
  validatePublishedMenuActor,
  validatePublishedNightChanges,
  type PublishedNight,
} from '../src/shared/menu.ts'

const nights: PublishedNight[] = [
  { planned_on: '2026-12-27', kind: 'dinner', dinner_id: 'stew' },
  { planned_on: '2026-12-28', kind: 'leftovers', dinner_id: null },
  { planned_on: '2026-12-29', kind: 'eating_out', dinner_id: null },
]

describe('published menu future-night rule', () => {
  it('treats a night as future only when planned_on is after America/Chicago today', () => {
    expect(isFuturePublishedNight('2026-12-28', '2026-12-27')).toBe(true)
    expect(isFuturePublishedNight('2026-12-27', '2026-12-27')).toBe(false)
    expect(isFuturePublishedNight('2026-12-26', '2026-12-27')).toBe(false)
    expect(chicagoTodayYmd(new Date('2026-12-28T05:30:00Z'))).toBe('2026-12-27')
    expect(chicagoTodayYmd(new Date('2026-12-28T06:30:00Z'))).toBe('2026-12-28')
  })

  it('lets the cook edit only a future night on a published menu', () => {
    expect(canCookEditPublishedNight({
      isCook: true,
      status: 'published',
      plannedOn: '2026-12-28',
      todayChicago: '2026-12-27',
    })).toBe(true)
    expect(canCookEditPublishedNight({
      isCook: true,
      status: 'published',
      plannedOn: '2026-12-27',
      todayChicago: '2026-12-27',
    })).toBe(false)
    expect(canCookEditPublishedNight({
      isCook: false,
      status: 'published',
      plannedOn: '2026-12-28',
      todayChicago: '2026-12-27',
    })).toBe(false)
    expect(publishedNightLockLabel('2026-12-27', '2026-12-27')).toBe('Today stays locked.')
    expect(publishedNightLockLabel('2026-12-26', '2026-12-27')).toBe('Past nights stay locked.')
    expect(publishedNightLockLabel('2026-12-28', '2026-12-27')).toBeNull()
  })
})

describe('republish one future night', () => {
  it('changes only the named future night', () => {
    const next = applyPublishedNightChanges(nights, [
      { planned_on: '2026-12-28', kind: 'dinner', dinner_id: 'tacos' },
    ])
    expect(next).toEqual([
      { planned_on: '2026-12-27', kind: 'dinner', dinner_id: 'stew' },
      { planned_on: '2026-12-28', kind: 'dinner', dinner_id: 'tacos' },
      { planned_on: '2026-12-29', kind: 'eating_out', dinner_id: null },
    ])
  })

  it('can change the whole published menu of future nights', () => {
    const next = applyPublishedNightChanges(nights, [
      { planned_on: '2026-12-28', kind: 'no_plan' },
      { planned_on: '2026-12-29', kind: 'leftovers' },
    ])
    expect(next.map((night) => night.kind)).toEqual(['dinner', 'no_plan', 'leftovers'])
    expect(next[0]).toEqual(nights[0])
  })

  it('rejects a member, today, a past night, and a night that is not on the menu', () => {
    expect(validatePublishedMenuActor({ isCook: false, status: 'published' })).toBe(
      'Only the cook can change a published menu.',
    )
    expect(validatePublishedNightChanges({
      isCook: true,
      status: 'published',
      todayChicago: '2026-12-27',
      roundDates: ['2026-12-27', '2026-12-28', '2026-12-29'],
      changes: [{ planned_on: '2026-12-27', kind: 'leftovers' }],
    })).toBe('Today and past nights stay locked.')
    expect(validatePublishedNightChanges({
      isCook: true,
      status: 'published',
      todayChicago: '2026-12-27',
      roundDates: ['2026-12-27', '2026-12-28', '2026-12-29'],
      changes: [{ planned_on: '2026-12-26', kind: 'leftovers' }],
    })).toBe('That night is not on this menu.')
    expect(validatePublishedNightChanges({
      isCook: false,
      status: 'published',
      todayChicago: '2026-12-27',
      roundDates: ['2026-12-28'],
      changes: [{ planned_on: '2026-12-28', kind: 'leftovers' }],
    })).toBe('Only the cook can change a published menu.')
    expect(validatePublishedNightChanges({
      isCook: true,
      status: 'published',
      todayChicago: '2026-12-27',
      roundDates: ['2026-12-28'],
      changes: [{ planned_on: '2026-12-28', kind: 'dinner', dinner_id: 'tacos' }],
    })).toBeNull()
  })

  it('reads a night choice the same way planning does', () => {
    expect(nightChangeFromSelect('2026-12-28', 'tacos')).toEqual({
      planned_on: '2026-12-28',
      kind: 'dinner',
      dinner_id: 'tacos',
    })
    expect(nightChangeFromSelect('2026-12-28', 'eating_out')).toEqual({
      planned_on: '2026-12-28',
      kind: 'eating_out',
    })
  })
})

describe('clear published menu confirmation', () => {
  it('asks before clearing the whole menu', () => {
    expect(CLEAR_PUBLISHED_MENU_CONFIRM).toBe(
      'Clear this whole published menu? Members will no longer see it on Home.',
    )
  })
})

describe('dinner-round published menu actions', () => {
  it('keeps republish and clear behind the cook login and the future-date check', () => {
    const source = readFileSync(join(import.meta.dirname, '..', 'supabase/functions/dinner-round/index.ts'), 'utf8')
    expect(source).toContain("body.action === 'republish_menu'")
    expect(source).toContain("body.action === 'clear_published_menu'")
    expect(source).toContain('requireAdmin')
    expect(source).toContain('validatePublishedNightChanges')
    expect(source).toContain('chicagoTodayYmd')
    expect(source).toContain(".eq('status', 'published')")
  })
})
