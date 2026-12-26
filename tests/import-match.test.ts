import { describe, expect, it } from 'vitest'
import { sourceHash } from '../src/shared/import/hash.ts'
import { buildImportPreview, matchImportedMeal } from '../src/shared/import/match.ts'
import type { ParsedRecipe } from '../src/shared/import/parseHtml.ts'

function recipe(partial: Partial<ParsedRecipe> & Pick<ParsedRecipe, 'recipeId' | 'name'>): ParsedRecipe {
  return {
    isFavorite: false,
    rating: 0,
    categories: [],
    sourceUrl: null,
    sourceText: null,
    servings: null,
    prepMinutes: null,
    cookMinutes: null,
    ingredients: '',
    directions: '',
    ...partial,
  }
}

describe('import matching on recipeId', () => {
  it('matches imported meals on recipeId and never matches user-added meals by name', async () => {
    const imported = recipe({ recipeId: 'aaa-111', name: 'Chili' })
    const existing = [
      {
        id: 'meal-imported',
        name: 'Old chili name',
        source_id: 'aaa-111',
        source_hash: await sourceHash(imported),
        source_url: null,
      },
      {
        id: 'meal-manual',
        name: 'Chili',
        source_id: null,
        source_hash: null,
        source_url: null,
      },
    ]

    expect(matchImportedMeal('aaa-111', existing)?.id).toBe('meal-imported')
    expect(matchImportedMeal('missing', existing)).toBeUndefined()

    const preview = await buildImportPreview({
      recipes: [recipe({ recipeId: 'bbb-222', name: 'Chili' })],
      failed: [],
      existing,
      hashOf: sourceHash,
    })
    expect(preview[0]?.group).toBe('possible_duplicate')
    expect(preview[0]?.existingMealId).toBe('meal-manual')
  })

  it('marks a known recipeId unchanged or changed from source_hash, not from the name', async () => {
    const original = recipe({ recipeId: 'ccc-333', name: 'Soup', ingredients: 'water' })
    const existing = [
      {
        id: 'meal-1',
        name: 'Soup',
        source_id: 'ccc-333',
        source_hash: await sourceHash(original),
        source_url: null,
      },
    ]
    const unchanged = await buildImportPreview({
      recipes: [original],
      failed: [],
      existing,
      hashOf: sourceHash,
    })
    const changed = await buildImportPreview({
      recipes: [recipe({ recipeId: 'ccc-333', name: 'Soup', ingredients: 'stock' })],
      failed: [],
      existing,
      hashOf: sourceHash,
    })
    expect(unchanged[0]?.group).toBe('unchanged')
    expect(changed[0]?.group).toBe('changed')
  })
})
