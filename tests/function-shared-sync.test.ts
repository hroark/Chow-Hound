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

  it('keeps published-menu rules in sync with the frontend module', () => {
    expect(read('supabase/functions/_shared/menu.ts')).toBe(read('src/shared/menu.ts'))
  })

  it('keeps Recipe Keeper import helpers in sync with the frontend modules', () => {
    const files = readdirSync(join(root, 'src/shared/import')).filter((name) => name.endsWith('.ts') && name !== 'readZip.ts')
    expect(files.length).toBeGreaterThan(0)
    for (const file of files) {
      expect(read(`supabase/functions/_shared/import/${file}`)).toBe(read(`src/shared/import/${file}`))
    }
  })

  it('imports fflate with an npm specifier so each function bundles without a shared deno.json', () => {
    const bundled = read('supabase/functions/_shared/import/readZip.ts')
    const frontend = read('src/shared/import/readZip.ts')
    expect(bundled).toContain("from 'npm:fflate@0.8.2'")
    expect(bundled).not.toMatch(/from ['"]fflate['"]/)
    expect(bundled.replace("from 'npm:fflate@0.8.2'", "from 'fflate'")).toBe(frontend)
  })
})
