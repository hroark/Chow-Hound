import { describe, expect, it } from 'vitest'
import { fetchAllRows, QUERY_PAGE } from '../src/lib/pages.ts'

describe('paged reads', () => {
  it('keeps requesting until a short page arrives', async () => {
    const source = Array.from({ length: QUERY_PAGE + 3 }, (_, index) => index)
    const rows = await fetchAllRows<number>(async (from, to) => ({
      data: source.slice(from, to + 1),
      error: null,
    }))
    expect(rows).toHaveLength(QUERY_PAGE + 3)
    expect(rows[0]).toBe(0)
    expect(rows.at(-1)).toBe(QUERY_PAGE + 2)
  })

  it('surfaces a page error instead of returning a partial list', async () => {
    await expect(fetchAllRows<number>(async () => ({
      data: null,
      error: { message: 'query failed' },
    }))).rejects.toThrow('query failed')
  })
})
