import { describe, expect, it } from 'vitest'
import { parseChicagoDeadline } from '../src/shared/deadline.ts'

describe('deadline parsing', () => {
  it('rejects a blank deadline with a clear error', () => {
    expect(() => parseChicagoDeadline('', 'suggestion deadline')).toThrow('Set the suggestion deadline.')
    expect(() => parseChicagoDeadline('   ', 'voting deadline')).toThrow('Set the voting deadline.')
  })

  it('rejects an invalid deadline with a clear error', () => {
    expect(() => parseChicagoDeadline('tonight', 'suggestion deadline')).toThrow(
      'Use a valid suggestion deadline in America/Chicago.',
    )
  })

  it('accepts a datetime-local value in America/Chicago', () => {
    expect(parseChicagoDeadline('2026-12-28T18:00', 'voting deadline')).toMatch(/Z$/)
  })
})
