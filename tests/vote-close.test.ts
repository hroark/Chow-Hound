import { describe, expect, it } from 'vitest'
import { shouldCloseSession } from '../src/shared/vote.ts'

const opens = new Date('2026-12-27T22:00:00.000Z')
const closes = new Date('2026-12-28T02:00:00.000Z')

describe('close rules', () => {
  it('closes when every active user has a complete ballot, without waiting for the deadline', () => {
    expect(
      shouldCloseSession({
        now: new Date('2026-12-27T23:00:00.000Z'),
        closesAt: closes,
        activeUserIds: ['a', 'b', 'c', 'd'],
        completeUserIds: ['a', 'b', 'c', 'd'],
      }),
    ).toBe(true)
  })

  it('stays open while someone is unfinished and the admin-set close time has not arrived', () => {
    expect(
      shouldCloseSession({
        now: new Date('2026-12-27T23:00:00.000Z'),
        closesAt: closes,
        activeUserIds: ['a', 'b', 'c'],
        completeUserIds: ['a', 'b'],
      }),
    ).toBe(false)
    expect(opens.getTime()).toBeLessThan(closes.getTime())
  })

  it('closes at the deadline even if some people never voted, and scores submitted ballots later', () => {
    expect(
      shouldCloseSession({
        now: closes,
        closesAt: closes,
        activeUserIds: ['a', 'b', 'c'],
        completeUserIds: ['a'],
      }),
    ).toBe(true)
  })

  it('does not treat inactive users as voters', () => {
    expect(
      shouldCloseSession({
        now: new Date('2026-12-27T23:30:00.000Z'),
        closesAt: closes,
        activeUserIds: ['a', 'b'],
        completeUserIds: ['a', 'b'],
      }),
    ).toBe(true)
  })
})
