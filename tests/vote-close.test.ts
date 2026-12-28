import { describe, expect, it } from 'vitest'
import { isPotOpen, shouldClosePot } from '../src/shared/vote.ts'

const endsAt = new Date('2026-12-29T02:00:00.000Z')
const before = new Date('2026-12-29T01:59:59.000Z')

describe('Pot close rules', () => {
  it('stays open until the end time, then closes even if some people never voted', () => {
    expect(shouldClosePot({ now: before, endsAt })).toBe(false)
    expect(shouldClosePot({ now: endsAt, endsAt })).toBe(true)
  })

  it('accepts meals and votes only while the round is open', () => {
    expect(isPotOpen({ now: before, endsAt, status: 'suggesting' })).toBe(true)
    expect(isPotOpen({ now: endsAt, endsAt, status: 'suggesting' })).toBe(false)
    expect(isPotOpen({ now: before, endsAt, status: 'results' })).toBe(false)
    expect(isPotOpen({ now: before, endsAt, status: 'published' })).toBe(false)
  })
})
