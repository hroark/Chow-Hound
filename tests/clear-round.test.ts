import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CLEAR_ROUND_CONFIRM, validateClearRound } from '../src/shared/menu.ts'

describe('clear the current round', () => {
  it('lets the cook clear a round at every stage before publishing', () => {
    for (const status of ['suggesting', 'empty', 'voting', 'results', 'planning']) {
      expect(validateClearRound({ isCook: true, status })).toBeNull()
    }
  })

  it('rejects a member, a missing round, and a published menu', () => {
    expect(validateClearRound({ isCook: false, status: 'voting' })).toBe('Only the cook can clear a round.')
    expect(validateClearRound({ isCook: true, status: undefined })).toBe('No dinner round is in progress.')
    expect(validateClearRound({ isCook: true, status: 'published' })).toContain('already published')
  })

  it('warns that clearing cannot be undone', () => {
    expect(CLEAR_ROUND_CONFIRM).toContain('This cannot be undone.')
  })

  it('checks the cook login before the server clears anything', () => {
    const source = readFileSync(join(import.meta.dirname, '..', 'supabase/functions/dinner-round/index.ts'), 'utf8')
    const clear = source.indexOf("body.action === 'clear_round'")
    expect(clear).toBeGreaterThan(source.indexOf('await requireAdmin(req)'))
    expect(source.slice(clear, clear + 800)).toContain(".neq('status', 'published')")
  })
})
