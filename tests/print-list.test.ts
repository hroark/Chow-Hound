import { describe, expect, it } from 'vitest'
import { mealSheet, wrapText } from '../src/lib/print.ts'
import { canPrintList, chosenMealList, votingClosedAt, type RoundBundle } from '../src/lib/round.ts'
import type { DinnerRound } from '../src/lib/types.ts'

const none: RoundBundle = { round: null, dinners: [], dishes: [], votes: [] }

function bundle(status: DinnerRound['status'], names: string[]): RoundBundle {
  const at = '2026-12-29T00:00:00Z'
  return {
    round: {
      id: 'r', status, suggest_closes_at: at, vote_closes_at: at, voting_opened_at: at,
      suggestions_closed_at: at, created_by: 'a', created_at: at, published_at: at,
    },
    dinners: names.map((name) => ({
      id: name, round_id: 'r', suggested_by: 'a', display_name: name, dish_key: name,
      from_pot: true, note: `${name} note`, created_at: at,
    })),
    dishes: names.map((name) => ({ dinner_id: name, meal_id: `m-${name}`, dish_name: name, sort_order: 0 })),
    votes: [],
  }
}

describe('printing the shared list', () => {
  const chosen = bundle('published', ['Tacos', 'Soup'])

  it('lists every chosen meal with its note', () => {
    expect(chosenMealList(chosen).map((meal) => [meal.name, meal.note])).toEqual([
      ['Tacos', 'Tacos note'],
      ['Soup', 'Soup note'],
    ])
  })

  it('is headed with the Central date voting closed, whether it ran out or was closed early', () => {
    const round = { ...bundle('published', []).round!, vote_closes_at: '2026-12-31T04:00:00Z' }
    const title = (closed: string | null) => mealSheet([], votingClosedAt({ ...round, suggestions_closed_at: closed })).title
    expect(title('2026-12-31T06:00:30Z')).toBe('Meal List - 12/30/2026')
    expect(title('2026-12-29T18:00:00Z')).toBe('Meal List - 12/29/2026')
    expect(title(null)).toBe('Meal List - 12/30/2026')
  })

  it('is for the admin, once a list is shared', () => {
    expect(canPrintList({ isAdmin: true, current: none, chosen })).toBe(true)
    expect(canPrintList({ isAdmin: false, current: none, chosen })).toBe(false)
    expect(canPrintList({ isAdmin: true, current: none, chosen: null })).toBe(false)
    expect(canPrintList({ isAdmin: true, current: none, chosen: bundle('published', []) })).toBe(false)
  })

  it('goes away when a new round starts', () => {
    expect(canPrintList({ isAdmin: true, current: bundle('suggesting', []), chosen })).toBe(false)
  })
  it('wraps long notes and web addresses without losing text', () => {
    const fits = (line: string) => line.length <= 10
    expect(wrapText('red cookbook page 212', fits)).toEqual(['red', 'cookbook', 'page 212'])
    expect(wrapText('see https://example.com/ziti', fits)).toEqual(['see', 'https://ex', 'ample.com/', 'ziti'])
  })
})
