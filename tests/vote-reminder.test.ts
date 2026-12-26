import { describe, expect, it } from 'vitest'
import { reminderInstant, shouldSendReminder } from '../src/shared/vote.ts'

describe('reminder relative to admin-set close', () => {
  it('schedules the reminder one hour before the close time the admin set', () => {
    const opensAt = new Date('2026-12-28T16:00:00.000Z')
    const closesAt = new Date('2026-12-28T23:30:00.000Z')
    expect(reminderInstant(opensAt, closesAt).toISOString()).toBe('2026-12-28T22:30:00.000Z')
  })

  it('does not use a fixed Sunday 7:00 PM reminder', () => {
    const opensAt = new Date('2026-12-30T18:00:00.000Z')
    const closesAt = new Date('2026-12-30T20:15:00.000Z')
    expect(reminderInstant(opensAt, closesAt).toISOString()).toBe('2026-12-30T19:15:00.000Z')
  })

  it('sends the reminder when the vote opens if one hour before close is before opens_at', () => {
    const opensAt = new Date('2026-12-28T22:00:00.000Z')
    const closesAt = new Date('2026-12-28T22:40:00.000Z')
    expect(reminderInstant(opensAt, closesAt).toISOString()).toBe(opensAt.toISOString())
    expect(
      shouldSendReminder({
        now: opensAt,
        opensAt,
        closesAt,
        alreadySent: false,
      }),
    ).toBe(true)
  })

  it('does not send the reminder twice', () => {
    const opensAt = new Date('2026-12-28T16:00:00.000Z')
    const closesAt = new Date('2026-12-28T20:00:00.000Z')
    expect(
      shouldSendReminder({
        now: new Date('2026-12-28T19:00:00.000Z'),
        opensAt,
        closesAt,
        alreadySent: true,
      }),
    ).toBe(false)
  })
})
