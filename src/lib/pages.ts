import { getSupabase } from './supabase.ts'

export const QUERY_PAGE = 200

export async function fetchAllRows<T>(
  loadPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = []
  let from = 0
  for (;;) {
    const to = from + QUERY_PAGE - 1
    const { data, error } = await loadPage(from, to)
    if (error) throw new Error(error.message)
    const page = data ?? []
    rows.push(...page)
    if (page.length < QUERY_PAGE) return rows
    from += QUERY_PAGE
  }
}

export async function cookedCounts(mealIds: string[]): Promise<Record<string, number>> {
  const unique = [...new Set(mealIds.filter(Boolean))]
  if (unique.length === 0) return {}
  const counts: Record<string, number> = {}
  for (let i = 0; i < unique.length; i += QUERY_PAGE) {
    const chunk = unique.slice(i, i + QUERY_PAGE)
    const { data, error } = await getSupabase().rpc('meal_cooked_counts', { p_meal_ids: chunk })
    if (error) throw new Error(error.message)
    for (const row of (data ?? []) as { meal_id: string; cooked_count: number }[]) {
      counts[row.meal_id] = Number(row.cooked_count)
    }
  }
  return counts
}

export function cookedLabel(count: number | undefined): string {
  const times = count ?? 0
  return times === 1 ? 'Cooked 1 time' : `Cooked ${times} times`
}
