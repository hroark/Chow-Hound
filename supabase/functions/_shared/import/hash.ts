import type { ParsedRecipe } from './parseHtml.ts'

export function importedFieldPayload(recipe: ParsedRecipe): string {
  return JSON.stringify({
    name: recipe.name,
    isFavorite: recipe.isFavorite,
    rating: recipe.rating,
    categories: [...recipe.categories].map((name) => name.trim()).sort((a, b) => a.localeCompare(b)),
    sourceUrl: recipe.sourceUrl,
    sourceText: recipe.sourceText,
    servings: recipe.servings,
    prepMinutes: recipe.prepMinutes,
    cookMinutes: recipe.cookMinutes,
    ingredients: recipe.ingredients,
    directions: recipe.directions,
  })
}

export async function sourceHash(recipe: ParsedRecipe): Promise<string> {
  const bytes = new TextEncoder().encode(importedFieldPayload(recipe))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
