import { describe, expect, it } from 'vitest'
import { dinnerDishKey, rankDinners, scoreDinners, type DinnerVote } from '../src/shared/vote.ts'

const dinners = ['a', 'b', 'c']

function vote(dinnerId: string, userId: string, score: -1 | 1): DinnerVote {
  return { dinnerId, userId, score }
}

describe('dinner round scoring', () => {
  it('counts thumbs up as +1, thumbs down as -1, and a missing vote as 0', () => {
    const scores = scoreDinners({
      dinnerIds: dinners,
      voterCount: 3,
      votes: [
        vote('a', 'u1', 1),
        vote('a', 'u2', 1),
        vote('b', 'u1', 1),
        vote('b', 'u2', -1),
        vote('c', 'u1', -1),
      ],
    })

    expect(scores).toEqual([
      { dinnerId: 'a', score: 2, up: 2, down: 0, none: 1 },
      { dinnerId: 'b', score: 0, up: 1, down: 1, none: 1 },
      { dinnerId: 'c', score: -1, up: 0, down: 1, none: 2 },
    ])
  })

  it('ranks dinners by score and keeps up, down, and no-vote counts', () => {
    const ranked = rankDinners(
      scoreDinners({
        dinnerIds: dinners,
        voterCount: 2,
        votes: [vote('a', 'u1', -1), vote('b', 'u1', 1), vote('b', 'u2', 1), vote('c', 'u2', 1)],
      }),
      { a: 'Soup', b: 'Tacos', c: 'Pizza' },
    )

    expect(ranked.map((row) => row.displayName)).toEqual(['Tacos', 'Pizza', 'Soup'])
    expect(ranked[0]).toMatchObject({ score: 2, up: 2, down: 0, none: 0 })
  })

  it('treats the same set of dishes as the same dinner', () => {
    expect(dinnerDishKey(['b', 'a'])).toBe(dinnerDishKey(['a', 'b', 'a']))
    expect(dinnerDishKey(['a'])).not.toBe(dinnerDishKey(['a', 'b']))
  })
})
