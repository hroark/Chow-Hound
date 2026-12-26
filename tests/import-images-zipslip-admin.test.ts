import { unzipSync, zipSync, strToU8 } from 'fflate'
import { describe, expect, it } from 'vitest'
import { assertCanImportRecipes, canImportRecipes } from '../src/shared/import/auth.ts'
import { parseRecipesHtml } from '../src/shared/import/parseHtml.ts'
import { readRecipeKeeperZip } from '../src/shared/import/readZip.ts'
import { assertSafeZipEntries, isUnsafeZipPath } from '../src/shared/import/zipSafety.ts'

function corruptZipEntryData(zip: Uint8Array, entryName: string): Uint8Array {
  const copy = zip.slice()
  const name = new TextEncoder().encode(entryName)
  const view = new DataView(copy.buffer, copy.byteOffset, copy.byteLength)
  for (let i = 0; i <= copy.length - 30; i++) {
    if (view.getUint32(i, true) !== 0x04034b50) continue
    const compressedSize = view.getUint32(i + 18, true)
    const nameLen = view.getUint16(i + 26, true)
    const extraLen = view.getUint16(i + 28, true)
    if (nameLen !== name.length) continue
    let matches = true
    for (let j = 0; j < nameLen; j++) {
      if (copy[i + 30 + j] !== name[j]) {
        matches = false
        break
      }
    }
    if (!matches) continue
    const dataStart = i + 30 + nameLen + extraLen
    if (compressedSize === 0 || dataStart + compressedSize > copy.length) {
      throw new Error(`Could not locate compressed data for ${entryName}`)
    }
    for (let k = 0; k < compressedSize; k++) {
      copy[dataStart + k] = copy[dataStart + k]! ^ 0xff
    }
    return copy
  }
  throw new Error(`Zip entry not found: ${entryName}`)
}

const RECIPE_HTML = `<!DOCTYPE html>
<html><body>
    <div class="recipe-details">
        <meta content="f69def7e-16f5-4432-a402-a033324e65fa" itemprop="recipeId">
        <meta content="False" itemprop="recipeIsFavourite">
        <meta content="0" itemprop="recipeRating">
        <h2 itemprop="name"> Tzatziki Sauce</h2>
        <div>
            Categories: <span>Sauce</span>
            <meta content="Sauce" itemprop="recipeCategory">
        </div>
        <div>
            Source: <span itemprop="recipeSource"><a href="https://example.com/tzatziki?utm=1&utm_source=mail">https://example.com/tzatziki?utm=1&amp;utm_source=mail</a></span>
        </div>
        <div>
            Serving size: <span itemprop="recipeYield">8</span>
        </div>
        <div>
            Preparation time: <span>10 mins</span>
            <meta content="PT10M" itemprop="prepTime">
        </div>
        <div>
            Cooking time: <span></span>
            <meta content="PT0S" itemprop="cookTime">
        </div>
        <div class="recipe-ingredients" itemprop="recipeIngredients">
            <p>1 English cucumber</p>
            <p></p>
            <p>2 cups Greek yogurt</p>
        </div>
        <div itemprop="recipeDirections">
            <p>1. Mix everything.</p>
            <p></p>
        </div>
        <div class="recipe-notes" itemprop="recipeNotes"><p>Do not import this note.</p></div>
        <h3>Photos</h3>
        <div class="recipe-photos-div"><img src="images/f69def7e-16f5-4432-a402-a033324e65fa_0.jpg" class="recipe-photos" itemprop=photo0 /></div>
    </div>
</body></html>`

describe('import ignoring images', () => {
  it('parses recipes.html and ignores image files in the zip', () => {
    const zip = zipSync({
      'recipes.html': strToU8(RECIPE_HTML),
      'images/f69def7e-16f5-4432-a402-a033324e65fa_0.jpg': new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
    })
    const result = readRecipeKeeperZip(zip)
    expect(result.htmlFound).toBe(true)
    expect(result.imageFilesIgnored).toBe(1)
    expect(result.recipes).toHaveLength(1)
    expect(result.recipes[0]?.name).toBe('Tzatziki Sauce')
    expect(result.recipes[0]?.cookMinutes).toBeNull()
    expect(result.recipes[0]?.ingredients).toBe('1 English cucumber\n2 cups Greek yogurt')
    expect(result.recipes[0]?.categories).toEqual(['Sauce'])
    expect(JSON.stringify(result)).not.toMatch(/\/9j\//)
  })

  it('reads recipes.html without inflating image entry bytes', () => {
    const imageName = 'images/f69def7e-16f5-4432-a402-a033324e65fa_0.jpg'
    const imageBytes = new Uint8Array(64 * 1024)
    for (let i = 0; i < imageBytes.length; i++) imageBytes[i] = (i * 31 + 17) & 0xff
    const zip = zipSync({
      'recipes.html': strToU8(RECIPE_HTML),
      [imageName]: imageBytes,
    })
    const corrupted = corruptZipEntryData(zip, imageName)
    expect(() => unzipSync(corrupted)).toThrow()

    const result = readRecipeKeeperZip(corrupted)
    expect(result.htmlFound).toBe(true)
    expect(result.imageFilesIgnored).toBe(1)
    expect(result.recipes).toHaveLength(1)
    expect(result.recipes[0]?.name).toBe('Tzatziki Sauce')
  })

  it('does not treat notes or photo markup as imported meal fields', () => {
    const parsed = parseRecipesHtml(RECIPE_HTML)
    expect(parsed.recipes[0]).not.toHaveProperty('notes')
    expect(parsed.recipes[0]).not.toHaveProperty('images')
    expect(parsed.recipes[0]?.directions).toBe('1. Mix everything.')
  })
})

describe('zip-slip rejection', () => {
  it('rejects parent-directory, absolute, and backslash paths', () => {
    expect(isUnsafeZipPath('../secret.txt')).toBe(true)
    expect(isUnsafeZipPath('images/../../etc/passwd')).toBe(true)
    expect(isUnsafeZipPath('/tmp/recipes.html')).toBe(true)
    expect(isUnsafeZipPath('images\\..\\recipes.html')).toBe(true)
    expect(() =>
      assertSafeZipEntries([
        { name: 'recipes.html', uncompressedSize: 10 },
        { name: '../outside.jpg', uncompressedSize: 10 },
      ]),
    ).toThrow(/not allowed/)
  })

  it('rejects a zip whose entries escape the extract root', () => {
    const zip = zipSync({
      'recipes.html': strToU8(RECIPE_HTML),
      '../escape.txt': strToU8('nope'),
    })
    expect(() => readRecipeKeeperZip(zip)).toThrow(/not allowed/)
  })
})

describe('import rejection for non-admin', () => {
  it('allows only an active admin login to import', () => {
    expect(canImportRecipes({ is_admin: true, is_active: true })).toBe(true)
    expect(canImportRecipes({ is_admin: false, is_active: true })).toBe(false)
    expect(canImportRecipes({ is_admin: true, is_active: false })).toBe(false)
    expect(canImportRecipes(null)).toBe(false)
    expect(() => assertCanImportRecipes({ is_admin: false, is_active: true })).toThrow(
      /admin login/,
    )
  })
})
