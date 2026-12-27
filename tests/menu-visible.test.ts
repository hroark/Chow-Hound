import { describe, expect, it } from 'vitest'
import { cookedLabel } from '../src/lib/pages.ts'
import {
  formatPlanDay,
  formatPlanDayCell,
  HOME_REDIRECT_PATHS,
  isResultsPlanningStatus,
  madeItAvailable,
  menuStillVisible,
  openPublishedMenus,
  POT_REMOVE_CONFIRM,
  selectedNightsLabel,
  showPublishedDinnerName,
  stageLabel,
  togglePickedDate,
  upcomingChicagoDates,
  type RoundBundle,
} from '../src/lib/round.ts'

function menu(id: string, dates: string[], publishedAt: string): RoundBundle {
  return {
    round: {
      id,
      status: 'published',
      suggest_closes_at: publishedAt,
      vote_closes_at: publishedAt,
      voting_opened_at: null,
      suggestions_closed_at: null,
      created_by: 'cook',
      created_at: publishedAt,
      published_at: publishedAt,
    },
    dates,
    dinners: [],
    dishes: [],
    votes: [],
    nights: [],
  }
}

describe('published menu visibility', () => {
  it('stays visible through the last planned date', () => {
    expect(menuStillVisible(['2026-12-28', '2026-12-30'], '2026-12-30')).toBe(true)
    expect(menuStillVisible(['2026-12-28', '2026-12-30'], '2026-12-29')).toBe(true)
  })

  it('hides after the last planned date', () => {
    expect(menuStillVisible(['2026-12-28', '2026-12-30'], '2026-12-31')).toBe(false)
    expect(menuStillVisible([], '2026-12-30')).toBe(false)
  })

  it('keeps every menu that has not ended, earliest first', () => {
    const open = openPublishedMenus([
      menu('next-week', ['2027-01-04', '2027-01-06'], '2026-12-27T18:00:00Z'),
      menu('this-week', ['2026-12-28', '2026-12-30'], '2026-12-20T18:00:00Z'),
      menu('ended', ['2026-12-21', '2026-12-23'], '2026-12-14T18:00:00Z'),
    ], '2026-12-28')
    expect(open.map((item) => item.round?.id)).toEqual(['this-week', 'next-week'])
  })
})

describe('pot remove confirmation', () => {
  it('says the dinner votes will be deleted too', () => {
    expect(POT_REMOVE_CONFIRM).toBe('Remove this dinner from the Pot? Its votes will be deleted too.')
  })
})

describe('home dinner round helpers', () => {
  it('offers the next 14 Chicago days and toggles a tapped night', () => {
    expect(upcomingChicagoDates(14, '2026-12-28')).toEqual([
      '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31',
      '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04',
      '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08',
      '2027-01-09', '2027-01-10',
    ])
    expect(togglePickedDate([], '2026-12-28')).toEqual(['2026-12-28'])
    expect(togglePickedDate(['2026-12-29'], '2026-12-28')).toEqual(['2026-12-28', '2026-12-29'])
    expect(togglePickedDate(['2026-12-28', '2026-12-29'], '2026-12-28')).toEqual(['2026-12-29'])
    expect(togglePickedDate(['2026-12-28'], '')).toEqual(['2026-12-28'])
    expect(formatPlanDayCell('2026-12-28')).toEqual({ weekday: 'Mon', day: '28' })
    expect(selectedNightsLabel(0)).toBe('0 nights selected')
    expect(selectedNightsLabel(1)).toBe('1 night selected')
    expect(selectedNightsLabel(3)).toBe('3 nights selected')
  })

  it('treats results, planning, and an empty Pot as one Home stage', () => {
    expect(isResultsPlanningStatus('results')).toBe(true)
    expect(isResultsPlanningStatus('planning')).toBe(true)
    expect(isResultsPlanningStatus('empty')).toBe(true)
    expect(isResultsPlanningStatus('voting')).toBe(false)
    expect(stageLabel('results')).toBe('Results')
    expect(stageLabel('planning')).toBe('Results')
  })

  it('sends the old round routes back to Home', () => {
    expect([...HOME_REDIRECT_PATHS]).toEqual(['/suggest', '/vote', '/results', '/plan', '/menu', '/suggestions', '/recipes'])
  })
})

describe('published menu night cards', () => {
  it('heads each night like Mon, Dec 28', () => {
    expect(formatPlanDay('2026-12-28')).toBe('Mon, Dec 28')
    expect(formatPlanDay('2026-12-27')).toBe('Sun, Dec 27')
  })

  it('shows Made it only on or after that night in America/Chicago', () => {
    expect(madeItAvailable('2026-12-28', '2026-12-27')).toBe(false)
    expect(madeItAvailable('2026-12-28', '2026-12-28')).toBe(true)
    expect(madeItAvailable('2026-12-28', '2026-12-29')).toBe(true)
    expect(madeItAvailable('2026-12-28', '')).toBe(false)
  })

  it('does not repeat a one-dish dinner name', () => {
    expect(showPublishedDinnerName('dinner', 1)).toBe(false)
    expect(showPublishedDinnerName('dinner', 2)).toBe(true)
    expect(showPublishedDinnerName('leftovers', 0)).toBe(true)
    expect(showPublishedDinnerName('eating_out', 0)).toBe(true)
    expect(showPublishedDinnerName('no_plan', 0)).toBe(true)
  })
})

describe('cooked tally label', () => {
  it('counts all records, including zero', () => {
    expect(cookedLabel(0)).toBe('Cooked 0 times')
    expect(cookedLabel(1)).toBe('Cooked 1 time')
    expect(cookedLabel(4)).toBe('Cooked 4 times')
  })
})
