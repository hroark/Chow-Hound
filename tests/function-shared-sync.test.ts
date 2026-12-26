import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(import.meta.dirname, '..')

function read(relative: string): string {
  return readFileSync(join(root, relative), 'utf8')
}

describe('Edge Function shared copies', () => {
  it('keeps vote helpers in sync with the frontend module', () => {
    expect(read('supabase/functions/_shared/vote.ts')).toBe(read('src/shared/vote.ts'))
  })

  it('keeps Recipe Keeper import helpers in sync with the frontend modules', () => {
    const files = readdirSync(join(root, 'src/shared/import')).filter((name) => name.endsWith('.ts'))
    expect(files.length).toBeGreaterThan(0)
    for (const file of files) {
      expect(read(`supabase/functions/_shared/import/${file}`)).toBe(read(`src/shared/import/${file}`))
    }
  })
})
