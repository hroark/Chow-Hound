import { handleOptions, jsonResponse } from '../_shared/cors.ts'
import { errorResponse, requireAdmin, ResponseError } from '../_shared/auth.ts'
import { assertCanImportRecipes } from '../../../src/shared/import/auth.ts'
import { sourceHash } from '../../../src/shared/import/hash.ts'
import type { ParsedRecipe } from '../../../src/shared/import/parseHtml.ts'
import type { PreviewRow } from '../../../src/shared/import/match.ts'

type Summary = {
  recipes: ParsedRecipe[]
  preview: PreviewRow[]
  imageFilesIgnored: number
}

Deno.serve(async (req) => {
  const options = handleOptions(req)
  if (options) return options
  try {
    const { admin, profile } = await requireAdmin(req)
    assertCanImportRecipes(profile)
    const body = await req.json() as { preview_id?: string; recipe_ids?: string[]; cancel?: boolean }
    if (!body.preview_id) throw new ResponseError('preview_id is required.', 400)

    const { data: preview, error } = await admin.from('import_previews').select('*').eq('id', body.preview_id).single()
    if (error || !preview) throw new ResponseError('Preview not found.', 404)
    if (preview.status !== 'ready') throw new ResponseError('Preview is no longer ready.', 400)

    if (body.cancel) {
      await cleanup(admin, preview.storage_path, preview.id, 'expired')
      return jsonResponse({ ok: true, cancelled: true })
    }

    const summary = preview.parsed_summary as Summary
    const selected = new Set((body.recipe_ids ?? summary.preview.filter((row) => row.group !== 'failed' && row.group !== 'unchanged').map((row) => row.recipeId).filter(Boolean)) as string[])
    const started = new Date().toISOString()
    let added = 0
    let updated = 0
    let skipped = 0
    const errors: { recipeId: string | null; error: string }[] = []

    for (const row of summary.preview) {
      if (row.group === 'failed' || !row.recipeId) {
        skipped += 1
        continue
      }
      if (row.group === 'unchanged' || !selected.has(row.recipeId)) {
        skipped += 1
        continue
      }
      const recipe = summary.recipes.find((item) => item.recipeId === row.recipeId)
      if (!recipe) {
        errors.push({ recipeId: row.recipeId, error: 'Parsed recipe missing.' })
        continue
      }
      try {
        if (row.group === 'new' || row.group === 'possible_duplicate') {
          await insertImportedMeal(admin, recipe)
          added += 1
        } else if (row.group === 'changed') {
          await updateImportedMeal(admin, recipe)
          updated += 1
        }
      } catch (err) {
        errors.push({ recipeId: row.recipeId, error: err instanceof Error ? err.message : 'Import failed' })
      }
    }

    await admin.from('import_runs').insert({
      user_id: profile.id,
      started_at: started,
      finished_at: new Date().toISOString(),
      added,
      updated,
      skipped,
      errors,
    })
    await cleanup(admin, preview.storage_path, preview.id, 'confirmed')
    return jsonResponse({ added, updated, skipped, errors, imageFilesIgnored: summary.imageFilesIgnored })
  } catch (error) {
    return errorResponse(error)
  }
})

async function insertImportedMeal(admin: Awaited<ReturnType<typeof requireAdmin>>['admin'], recipe: ParsedRecipe) {
  const hash = await sourceHash(recipe)
  const { data: meal, error } = await admin
    .from('meals')
    .insert({
      name: recipe.name,
      source_id: recipe.recipeId,
      source_hash: hash,
      source_url: recipe.sourceUrl,
      source_text: recipe.sourceText,
      ingredients: recipe.ingredients,
      directions: recipe.directions,
      prep_minutes: recipe.prepMinutes,
      cook_minutes: recipe.cookMinutes,
      servings: recipe.servings,
      is_favorite: recipe.isFavorite,
      rating: recipe.rating,
      imported_is_favorite: recipe.isFavorite,
      imported_rating: recipe.rating,
    })
    .select('id')
    .single()
  if (error || !meal) throw error ?? new Error('Insert failed')
  await replaceImportTags(admin, meal.id, recipe.categories)
}

async function updateImportedMeal(admin: Awaited<ReturnType<typeof requireAdmin>>['admin'], recipe: ParsedRecipe) {
  const { data: meal, error } = await admin.from('meals').select('*').eq('source_id', recipe.recipeId).single()
  if (error || !meal) throw error ?? new Error('Imported meal not found')
  const hash = await sourceHash(recipe)
  const favoriteUnchanged = meal.is_favorite === meal.imported_is_favorite
  const ratingUnchanged = meal.rating === meal.imported_rating
  const { error: updateError } = await admin
    .from('meals')
    .update({
      name: recipe.name,
      source_hash: hash,
      source_url: recipe.sourceUrl,
      source_text: recipe.sourceText,
      ingredients: recipe.ingredients,
      directions: recipe.directions,
      prep_minutes: recipe.prepMinutes,
      cook_minutes: recipe.cookMinutes,
      servings: recipe.servings,
      is_favorite: favoriteUnchanged ? recipe.isFavorite : meal.is_favorite,
      rating: ratingUnchanged ? recipe.rating : meal.rating,
      imported_is_favorite: recipe.isFavorite,
      imported_rating: recipe.rating,
    })
    .eq('id', meal.id)
  if (updateError) throw updateError
  await replaceImportTags(admin, meal.id, recipe.categories)
}

async function replaceImportTags(
  admin: Awaited<ReturnType<typeof requireAdmin>>['admin'],
  mealId: string,
  categories: string[],
) {
  const { data: existing } = await admin.from('meal_tags').select('tag_id, origin').eq('meal_id', mealId)
  const importTagIds = (existing ?? []).filter((row) => row.origin === 'import').map((row) => row.tag_id)
  if (importTagIds.length > 0) {
    await admin.from('meal_tags').delete().eq('meal_id', mealId).in('tag_id', importTagIds)
  }
  for (const name of categories) {
    const tagId = await ensureTag(admin, name)
    const already = (existing ?? []).find((row) => row.tag_id === tagId)
    if (already) continue
    await admin.from('meal_tags').insert({ meal_id: mealId, tag_id: tagId, origin: 'import' })
  }
}

async function ensureTag(admin: Awaited<ReturnType<typeof requireAdmin>>['admin'], name: string) {
  const trimmed = name.trim()
  const { data: found } = await admin.from('tags').select('id, name')
  const match = (found ?? []).find((tag) => tag.name.trim().toLowerCase() === trimmed.toLowerCase())
  if (match) return match.id as string
  const { data, error } = await admin.from('tags').insert({ name: trimmed }).select('id').single()
  if (error || !data) throw error ?? new Error('Could not create tag')
  return data.id as string
}

async function cleanup(
  admin: Awaited<ReturnType<typeof requireAdmin>>['admin'],
  storagePath: string,
  previewId: string,
  status: 'confirmed' | 'expired',
) {
  await admin.storage.from('import-zips').remove([storagePath])
  await admin.from('import_previews').update({ status, parsed_summary: {} }).eq('id', previewId)
}
