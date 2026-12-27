import { describe, expect, it } from 'vitest'
import { reminderInstant, shouldSendReminder } from '../src/shared/vote.ts'

describe('reminder relative to the voting deadline', () => {
  it('schedules the reminder one hour before the voting deadline', () => {
    const opened = new Date('2026-12-28T16:00:00.000Z')
    const closesAt = new Date('2026-12-28T23:30:00.000Z')
    expect(reminderInstant(opened, closesAt).toISOString()).toBe('2026-12-28T22:30:00.000Z')
  })

  it('sends the reminder when voting opens if one hour before close is before voting opened', () => {
    const opened = new Date('2026-12-28T22:00:00.000Z')
    const closesAt = new Date('2026-12-28T22:40:00.000Z')
    expect(reminderInstant(opened, closesAt).toISOString()).toBe(opened.toISOString())
    expect(shouldSendReminder({
      now: opened,
      votingOpenedAt: opened,
      voteClosesAt: closesAt,
      alreadySent: false,
    })).toBe(true)
  })

  it('does not send the reminder twice', () => {
    const opened = new Date('2026-12-28T16:00:00.000Z')
    const closesAt = new Date('2026-12-28T20:00:00.000Z')
    expect(shouldSendReminder({
      now: new Date('2026-12-28T19:00:00.000Z'),
      votingOpenedAt: opened,
      voteClosesAt: closesAt,
      alreadySent: true,
    })).toBe(false)
  })
})
