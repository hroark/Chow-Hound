import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { sourceHash } from '../src/shared/import/hash.ts'
import { buildImportPreview, matchImportedMeal } from '../src/shared/import/match.ts'
import { parseRecipesHtml } from '../src/shared/import/parseHtml.ts'
import { readRecipeKeeperZip } from '../src/shared/import/readZip.ts'

const MIXED_HTML = `<!DOCTYPE html>
<html><body>
    <div class="recipe-details">
        <meta content="f0431dab-f377-436f-b84f-0c28180f129d" itemprop="recipeId">
        <meta content="True" itemprop="recipeIsFavourite">
        <meta content="5" itemprop="recipeRating">
        <h2 itemprop="name">60+ Summer Dinner Ideas</h2>
        <div>
            Courses: <span itemprop="recipeCourse"></span>
        </div>
        <div>
            Categories: <span></span>
        </div>
        <div>
            Collections: <span></span>
        </div>
        <div>
            Source: <span itemprop="recipeSource"><a href="https://example.com/summer">https://example.com/summer</a></span>
        </div>
        <div>
            Serving size: <span itemprop="recipeYield">3-4 servings</span>
        </div>
        <div>
            Preparation time: <span>15 mins</span>
            <meta content="PT15M" itemprop="prepTime">
        </div>
        <div>
            Cooking time: <span>15 mins</span>
            <meta content="PT15M" itemprop="cookTime">
        </div>
        <div class="recipe-ingredients" itemprop="recipeIngredients">
            <p>1 tomato</p>
        </div>
        <div itemprop="recipeDirections">
            <p>1. Slice the tomato.</p>
        </div>
        <div class="recipe-notes" itemprop="recipeNotes"><p>Do not import this note.</p></div>
        <h3>Nutrition</h3>
        <meta content="120" itemprop="recipeNutCalories">
        <h3>Photos</h3>
        <div class="recipe-photos-div"><img src="images/f0431dab-f377-436f-b84f-0c28180f129d_0.jpg" class="recipe-photos" itemprop=photo0 /></div>
    </div>
    <div class="recipe-details">
        <meta content="f69def7e-16f5-4432-a402-a033324e65fa" itemprop="recipeId">
        <meta content="False" itemprop="recipeIsFavourite">
        <meta content="0" itemprop="recipeRating">
        <h2 itemprop="name">Tzatziki Sauce</h2>
        <div>
            Categories: <span>Sauce</span>
            <meta content="Sauce" itemprop="recipeCategory">
        </div>
        <div class="recipe-ingredients" itemprop="recipeIngredients">
            <p>1 English cucumber</p>
        </div>
        <div itemprop="recipeDirections">
            <p>1. Mix everything.</p>
        </div>
    </div>
</body></html>`

describe('import recipes without categories', () => {
  it('parses recipes that have no categories and leaves their tags empty', () => {
    const parsed = parseRecipesHtml(MIXED_HTML)
    expect(parsed.failed).toEqual([])
    expect(parsed.recipes).toHaveLength(2)

    const uncategorized = parsed.recipes.find((recipe) => recipe.recipeId === 'f0431dab-f377-436f-b84f-0c28180f129d')
    const categorized = parsed.recipes.find((recipe) => recipe.recipeId === 'f69def7e-16f5-4432-a402-a033324e65fa')

    expect(uncategorized?.name).toBe('60+ Summer Dinner Ideas')
    expect(uncategorized?.categories).toEqual([])
    expect(uncategorized?.isFavorite).toBe(true)
    expect(uncategorized?.rating).toBe(5)
    expect(uncategorized).not.toHaveProperty('notes')
    expect(uncategorized).not.toHaveProperty('nutrition')
    expect(uncategorized).not.toHaveProperty('images')
    expect(JSON.stringify(uncategorized)).not.toContain('Do not import this note.')
    expect(JSON.stringify(uncategorized)).not.toContain('recipeNutCalories')

    expect(categorized?.categories).toEqual(['Sauce'])
    expect(categorized?.isFavorite).toBe(false)
    expect(categorized?.rating).toBe(0)
  })

  it('imports every recipe from a zip, including recipes with no categories, and still ignores images', () => {
    const zip = zipSync({
      'recipes.html': strToU8(MIXED_HTML),
      'images/f0431dab-f377-436f-b84f-0c28180f129d_0.jpg': new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
    })
    const result = readRecipeKeeperZip(zip)
    expect(result.recipes).toHaveLength(2)
    expect(result.failed).toEqual([])
    expect(result.imageFilesIgnored).toBe(1)
    expect(result.recipes.map((recipe) => recipe.categories)).toEqual([[], ['Sauce']])
    expect(JSON.stringify(result)).not.toMatch(/\/9j\//)
  })

  it('previews and rematches uncategorized recipes on recipeId', async () => {
    const parsed = parseRecipesHtml(MIXED_HTML)
    const uncategorized = parsed.recipes[0]!
    const preview = await buildImportPreview({
      recipes: parsed.recipes,
      failed: parsed.failed,
      existing: [],
      hashOf: sourceHash,
    })
    expect(preview).toHaveLength(2)
    expect(preview.every((row) => row.group === 'new')).toBe(true)
    expect(preview.map((row) => row.recipeId)).toEqual([
      'f0431dab-f377-436f-b84f-0c28180f129d',
      'f69def7e-16f5-4432-a402-a033324e65fa',
    ])

    const existing = [
      {
        id: 'meal-uncategorized',
        name: 'Old summer list',
        source_id: uncategorized.recipeId,
        source_hash: await sourceHash(uncategorized),
        source_url: uncategorized.sourceUrl,
      },
    ]
    expect(matchImportedMeal(uncategorized.recipeId, existing)?.id).toBe('meal-uncategorized')

    const rematch = await buildImportPreview({
      recipes: parsed.recipes,
      failed: [],
      existing,
      hashOf: sourceHash,
    })
    expect(rematch[0]?.group).toBe('unchanged')
    expect(rematch[0]?.existingMealId).toBe('meal-uncategorized')
    expect(rematch[1]?.group).toBe('new')
  })
})
