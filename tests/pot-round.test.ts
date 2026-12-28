import { describe, expect, it } from 'vitest'
import { cookedLabel } from '../src/lib/pages.ts'
import { HOME_REDIRECT_PATHS, mealIdsInPot, POT_REMOVE_CONFIRM, rankedResults, roundIsOpen, timeLeftLabel, type RoundBundle } from '../src/lib/round.ts'
import { cleanFreeFormMeal, noteUrl, validateEndTime, validateFreeFormMeal, validateRemoveDinner } from '../src/shared/menu.ts'

const now = new Date('2026-12-28T18:00:00Z')
const endsAt = '2026-12-30T21:30:00Z'

function bundle(status: 'suggesting' | 'results' = 'suggesting'): RoundBundle {
  const dinner = (id: string, name: string) => ({
    id, round_id: 'r', suggested_by: 'u1', display_name: name, dish_key: id, from_pot: true, note: null, created_at: endsAt,
  })
  return {
    round: {
      id: 'r', status, suggest_closes_at: endsAt, vote_closes_at: endsAt, voting_opened_at: null,
      suggestions_closed_at: null, created_by: 'admin', created_at: endsAt, published_at: null,
    },
    dinners: [dinner('d1', 'Soup'), dinner('d2', 'Tacos')],
    dishes: [
      { dinner_id: 'd1', meal_id: 'soup', dish_name: 'Soup', sort_order: 0 },
      { dinner_id: 'd2', meal_id: 'tacos', dish_name: 'Tacos', sort_order: 0 },
    ],
    votes: [{ dinner_id: 'd2', user_id: 'u1', score: 1, updated_at: endsAt }],
  }
}

describe('a round with one end time', () => {
  it('requires a future end time', () => {
    expect(validateEndTime(undefined, now)).toBe('Choose the date and time the round ends.')
    expect(validateEndTime('later', now)).toBe('Choose the date and time the round ends.')
    expect(validateEndTime(now.toISOString(), now)).toBe('The end time must be in the future.')
    expect(validateEndTime(endsAt, now)).toBeNull()
  })

  it('is open for adding and voting until the end time or an early close', () => {
    expect(roundIsOpen(bundle().round, now)).toBe(true)
    expect(roundIsOpen(bundle().round, new Date(endsAt))).toBe(false)
    expect(roundIsOpen(bundle('results').round, now)).toBe(false)
    expect(roundIsOpen(null, now)).toBe(false)
  })

  it('shows the time left', () => {
    expect(timeLeftLabel(endsAt, now)).toBe('2 days 3 hours left')
    expect(timeLeftLabel('2026-12-28T19:01:00Z', now)).toBe('1 hour 1 minute left')
    expect(timeLeftLabel('2026-12-28T18:00:20Z', now)).toBe('1 minute left')
    expect(timeLeftLabel('2026-12-28T17:00:00Z', now)).toBe('Time is up')
  })
})

describe('the Pot', () => {
  it('marks recipes that are already in it', () => {
    expect(mealIdsInPot(bundle())).toEqual(['soup', 'tacos'])
  })

  it('ranks meals by thumbs', () => {
    expect(rankedResults(bundle('results'), 3).map((row) => row.displayName)).toEqual(['Tacos', 'Soup'])
  })

  it('lets members take back only their own meals while it is open, and the admin remove any meal', () => {
    expect(validateRemoveDinner({ isAdmin: false, isMine: true, potOpen: true })).toBeNull()
    expect(validateRemoveDinner({ isAdmin: false, isMine: false, potOpen: true })).toContain('Only the person who added')
    expect(validateRemoveDinner({ isAdmin: false, isMine: true, potOpen: false })).toContain('Only the admin')
    expect(validateRemoveDinner({ isAdmin: true, isMine: false, potOpen: false })).toBeNull()
  })

  it('warns that votes go with a removed meal', () => {
    expect(POT_REMOVE_CONFIRM).toContain('Its votes will be deleted too.')
  })
})

it('sends the old round routes back to Home', () => {
  expect([...HOME_REDIRECT_PATHS]).toEqual(['/suggest', '/vote', '/results', '/plan', '/menu', '/suggestions', '/recipes'])
})

it('counts all cooked records, including zero', () => {
  expect(cookedLabel(0)).toBe('Cooked 0 times')
  expect(cookedLabel(1)).toBe('Cooked 1 time')
  expect(cookedLabel(4)).toBe('Cooked 4 times')
})

describe('meals typed by hand', () => {
  it('needs only a name, and tidies the name and note', () => {
    expect(cleanFreeFormMeal('  Sheet  pan gnocchi ', '  ')).toEqual({ name: 'Sheet pan gnocchi', note: null })
    expect(cleanFreeFormMeal('Pho', ' Joy of Cooking, p. 80 ')).toEqual({ name: 'Pho', note: 'Joy of Cooking, p. 80' })
    expect(validateFreeFormMeal(cleanFreeFormMeal('Pho', undefined))).toBeNull()
    expect(validateFreeFormMeal(cleanFreeFormMeal('  ', 'note'))).toBe('Type a meal name.')
    expect(validateFreeFormMeal(cleanFreeFormMeal('x'.repeat(121), ''))).toContain('meal name')
    expect(validateFreeFormMeal(cleanFreeFormMeal('Pho', 'x'.repeat(501)))).toContain('note')
  })

  it('links a note only when it is a web address', () => {
    expect(noteUrl('https://example.com/pho')).toBe('https://example.com/pho')
    expect(noteUrl('Joy of Cooking')).toBeNull()
    expect(noteUrl('see https://example.com')).toBeNull()
    expect(noteUrl('javascript:alert(1)')).toBeNull()
    expect(noteUrl(null)).toBeNull()
  })
})
