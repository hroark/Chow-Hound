import type { FailedRecipe, ParsedRecipe } from './parseHtml.ts'

export type ExistingMeal = {
  id: string
  name: string
  source_id: string | null
  source_hash: string | null
  source_url: string | null
}

export type PreviewRow = {
  recipeId: string | null
  name: string | null
  group: 'new' | 'changed' | 'unchanged' | 'possible_duplicate' | 'failed'
  reason?: string
  existingMealId?: string
}

export async function buildImportPreview(opts: {
  recipes: ParsedRecipe[]
  failed: FailedRecipe[]
  existing: ExistingMeal[]
  hashOf: (recipe: ParsedRecipe) => Promise<string>
}): Promise<PreviewRow[]> {
  const bySource = new Map(
    opts.existing.filter((meal) => meal.source_id).map((meal) => [meal.source_id!.toLowerCase(), meal]),
  )
  const rows: PreviewRow[] = []

  for (const recipe of opts.recipes) {
    const hash = await opts.hashOf(recipe)
    const matched = bySource.get(recipe.recipeId.toLowerCase())
    const duplicate = possibleDuplicate(recipe, opts.existing)
    if (matched) {
      rows.push({
        recipeId: recipe.recipeId,
        name: recipe.name,
        group: matched.source_hash === hash ? 'unchanged' : 'changed',
        existingMealId: matched.id,
        reason: duplicate ? `Possible duplicate of ${duplicate.name}` : undefined,
      })
      continue
    }
    rows.push({
      recipeId: recipe.recipeId,
      name: recipe.name,
      group: duplicate ? 'possible_duplicate' : 'new',
      existingMealId: duplicate?.id,
      reason: duplicate
        ? `Same name or source URL as ${duplicate.name}, different recipeId`
        : undefined,
    })
  }

  for (const fail of opts.failed) {
    rows.push({
      recipeId: fail.recipeId,
      name: fail.name,
      group: 'failed',
      reason: fail.reason,
    })
  }

  return rows
}

function possibleDuplicate(recipe: ParsedRecipe, existing: ExistingMeal[]): ExistingMeal | undefined {
  const name = recipe.name.trim().toLowerCase()
  const url = recipe.sourceUrl?.trim().toLowerCase() ?? null
  return existing.find((meal) => {
    if (meal.source_id && meal.source_id.toLowerCase() === recipe.recipeId.toLowerCase()) return false
    const sameName = meal.name.trim().toLowerCase() === name
    const sameUrl = Boolean(url && meal.source_url && meal.source_url.trim().toLowerCase() === url)
    return sameName || sameUrl
  })
}

export function matchImportedMeal(
  recipeId: string,
  existing: ExistingMeal[],
): ExistingMeal | undefined {
  const id = recipeId.toLowerCase()
  return existing.find((meal) => meal.source_id !== null && meal.source_id.toLowerCase() === id)
}
