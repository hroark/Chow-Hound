import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { validateReopenList } from '../src/shared/menu.ts'

describe('reopening a shared list', () => {
  it('works for the newest shared list when no round is in progress', () => {
    expect(validateReopenList({ status: 'published', isNewest: true, roundInProgress: false })).toBeNull()
  })

  it('refuses an unshared round, an older list, and a second Pot', () => {
    expect(validateReopenList({ status: 'results', isNewest: false, roundInProgress: true })).toContain('not been shared')
    expect(validateReopenList({ status: 'published', isNewest: false, roundInProgress: false })).toContain('newest')
    expect(validateReopenList({ status: 'published', isNewest: true, roundInProgress: true })).toContain('already in progress')
  })

  it('is admin only on the server and never touches the meals or votes', () => {
    const source = readFileSync(join(import.meta.dirname, '..', 'supabase/functions/dinner-round/index.ts'), 'utf8')
    const start = source.indexOf("body.action === 'reopen_list'")
    expect(start).toBeGreaterThan(source.indexOf('await requireAdmin(req)'))
    const block = source.slice(start, source.indexOf("body.action === 'close_pot'"))
    expect(block).not.toMatch(/round_dinners|round_votes/)
  })
})
