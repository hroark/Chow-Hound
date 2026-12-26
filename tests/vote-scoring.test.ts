import { describe, expect, it } from 'vitest'
import { isCompleteBallot, scoreVote, type Ballot } from '../src/shared/vote.ts'

const candidates = ['a', 'b', 'c', 'd']

function ballot(userId: string, scores: Record<string, 0 | 1 | 2>): Ballot {
  return { userId, scores }
}

describe('vote scoring', () => {
  it('counts Yes as 2, Maybe as 1, and No as 0, and picks the top winner_count meals', () => {
    const result = scoreVote({
      candidateIds: candidates,
      winnerCount: 3,
      ballots: [
        ballot('u1', { a: 2, b: 2, c: 1, d: 0 }),
        ballot('u2', { a: 2, b: 1, c: 1, d: 0 }),
        ballot('u3', { a: 1, b: 2, c: 0, d: 0 }),
      ],
    })

    expect(result.totals).toEqual({ a: 5, b: 5, c: 2, d: 0 })
    expect(result.winners).toHaveLength(3)
    expect(result.winners).toEqual(expect.arrayContaining(['a', 'b', 'c']))
    expect(result.usedRandomTieBreak).toBe(false)
  })

  it('ignores incomplete ballots and does not hard-code a household of three', () => {
    const result = scoreVote({
      candidateIds: candidates,
      winnerCount: 3,
      ballots: [
        ballot('u1', { a: 2, b: 0, c: 0, d: 0 }),
        ballot('u2', { a: 2, b: 2, c: 2 }),
        ballot('u3', { a: 0, b: 2, c: 0, d: 0 }),
        ballot('u4', { a: 0, b: 0, c: 2, d: 0 }),
      ],
    })

    expect(isCompleteBallot(candidates, { a: 2, b: 2, c: 2 })).toBe(false)
    expect(result.completeUserIds).toEqual(['u1', 'u3', 'u4'])
    expect(result.totals).toEqual({ a: 2, b: 2, c: 2, d: 0 })
  })

  it('chooses among meals tied at the cutoff at random', () => {
    const sequence = [0.9, 0.1, 0.8]
    let i = 0
    const result = scoreVote({
      candidateIds: candidates,
      winnerCount: 3,
      rng: () => sequence[i++ % sequence.length],
      ballots: [
        ballot('u1', { a: 2, b: 2, c: 1, d: 1 }),
        ballot('u2', { a: 2, b: 2, c: 1, d: 1 }),
      ],
    })

    expect(result.totals).toEqual({ a: 4, b: 4, c: 2, d: 2 })
    expect(result.usedRandomTieBreak).toBe(true)
    expect(result.winners).toHaveLength(3)
    expect(result.winners.slice(0, 2).sort()).toEqual(['a', 'b'])
    expect(['c', 'd']).toContain(result.winners[2])
  })

  it('closes with no winners when nobody submitted a complete ballot', () => {
    const result = scoreVote({
      candidateIds: candidates,
      winnerCount: 3,
      ballots: [ballot('u1', { a: 2, b: 1 })],
    })
    expect(result.winners).toEqual([])
    expect(result.completeUserIds).toEqual([])
  })
})
