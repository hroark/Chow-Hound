import { handleOptions, jsonResponse } from '../_shared/cors.ts'
import { errorResponse, requireAdmin, ResponseError } from '../_shared/auth.ts'
import { assertCanImportRecipes } from '../_shared/import/auth.ts'
import { sourceHash } from '../_shared/import/hash.ts'
import { buildImportPreview } from '../_shared/import/match.ts'
import { readRecipeKeeperZip } from '../_shared/import/readZip.ts'
import { MAX_ZIP_BYTES } from '../_shared/import/zipSafety.ts'

Deno.serve(async (req) => {
  const options = handleOptions(req)
  if (options) return options
  try {
    const { admin, profile } = await requireAdmin(req)
    assertCanImportRecipes(profile)

    const body = await req.json() as { storage_path?: string }
    const path = body.storage_path?.trim() ?? ''
    if (!path || path.includes('..') || path.startsWith('/')) {
      throw new ResponseError('Invalid storage path.', 400)
    }

    const { data: file, error } = await admin.storage.from('import-zips').download(path)
    if (error || !file) throw new ResponseError('Could not read the uploaded zip.', 400)
    if (file.size > MAX_ZIP_BYTES) {
      throw new ResponseError('Zip is larger than the 80 MB upload limit.', 400)
    }
    const bytes = new Uint8Array(await file.arrayBuffer())
    const parsed = readRecipeKeeperZip(bytes)

    const { data: meals } = await admin.from('meals').select('id, name, source_id, source_hash, source_url')
    const preview = await buildImportPreview({
      recipes: parsed.recipes,
      failed: parsed.failed,
      existing: meals ?? [],
      hashOf: sourceHash,
    })

    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    const summary = {
      imageFilesIgnored: parsed.imageFilesIgnored,
      recipes: parsed.recipes,
      preview,
    }
    const { data: row, error: insertError } = await admin
      .from('import_previews')
      .insert({
        user_id: profile.id,
        storage_path: path,
        parsed_summary: summary,
        expires_at: expires,
        status: 'ready',
      })
      .select('id, expires_at, status')
      .single()
    if (insertError) throw insertError

    return jsonResponse({
      preview_id: row.id,
      expires_at: row.expires_at,
      imageFilesIgnored: parsed.imageFilesIgnored,
      preview,
    })
  } catch (error) {
    return errorResponse(error)
  }
})
