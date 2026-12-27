import { describe, expect, it } from 'vitest'
import { canAcceptSuggestion, canAcceptVote, shouldCloseSuggestions, shouldCloseVoting } from '../src/shared/vote.ts'

const suggestCloses = new Date('2026-12-28T02:00:00.000Z')
const voteCloses = new Date('2026-12-29T02:00:00.000Z')

describe('round close rules', () => {
  it('closes suggestions at the suggestion deadline', () => {
    expect(shouldCloseSuggestions({ now: suggestCloses, suggestClosesAt: suggestCloses })).toBe(true)
    expect(shouldCloseSuggestions({
      now: new Date('2026-12-28T01:00:00.000Z'),
      suggestClosesAt: suggestCloses,
    })).toBe(false)
  })

  it('keeps voting open until the voting deadline, even if every person has voted', () => {
    expect(shouldCloseVoting({
      now: new Date('2026-12-28T20:00:00.000Z'),
      voteClosesAt: voteCloses,
    })).toBe(false)
  })

  it('closes voting at the deadline even if some people never voted', () => {
    expect(shouldCloseVoting({ now: voteCloses, voteClosesAt: voteCloses })).toBe(true)
  })

  it('rejects a late vote after the voting deadline', () => {
    expect(canAcceptVote({ now: voteCloses, voteClosesAt: voteCloses, status: 'voting' })).toBe(false)
    expect(canAcceptVote({
      now: new Date('2026-12-28T20:00:00.000Z'),
      voteClosesAt: voteCloses,
      status: 'voting',
    })).toBe(true)
  })

  it('accepts a thumbs vote while suggestions are still open', () => {
    expect(canAcceptVote({
      now: new Date('2026-12-27T20:00:00.000Z'),
      voteClosesAt: voteCloses,
      status: 'suggesting',
    })).toBe(true)
    expect(canAcceptVote({
      now: voteCloses,
      voteClosesAt: voteCloses,
      status: 'suggesting',
    })).toBe(false)
  })

  it('rejects a new dinner once suggestions have closed', () => {
    expect(canAcceptSuggestion({
      now: new Date('2026-12-28T01:00:00.000Z'),
      suggestClosesAt: suggestCloses,
      status: 'voting',
    })).toBe(false)
  })
})
