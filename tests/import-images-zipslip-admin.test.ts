import { deflateSync, unzipSync, zipSync, strToU8 } from 'fflate'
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

  it('reads Recipe Keeper Zip64 headers that store 0xFFFFFFFF sizes without a Zip64 EOCD', () => {
    const imageName = 'images/f69def7e-16f5-4432-a402-a033324e65fa_0.jpg'
    const imageBytes = new Uint8Array(256 * 1024)
    for (let i = 0; i < imageBytes.length; i++) imageBytes[i] = (i * 31 + 17) & 0xff
    const zip = recipeKeeperZip64({
      'recipes.html': strToU8(RECIPE_HTML),
      [imageName]: imageBytes,
    })
    expect(zip[zip.length - 22]).toBe(0x50)
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength)
    expect(view.getUint32(zip.length - 22, true)).toBe(0x06054b50)
    expect(view.getUint32(0, true)).toBe(0x04034b50)
    expect(view.getUint32(18, true)).toBe(0xffffffff)
    expect(view.getUint32(22, true)).toBe(0xffffffff)

    const result = readRecipeKeeperZip(zip)
    expect(result.htmlFound).toBe(true)
    expect(result.imageFilesIgnored).toBe(1)
    expect(result.recipes).toHaveLength(1)
    expect(result.recipes[0]?.recipeId).toBe('f69def7e-16f5-4432-a402-a033324e65fa')
    expect(result.recipes[0]?.name).toBe('Tzatziki Sauce')
  })

  it('rejects a Zip64 entry whose real size is missing from the extra field', () => {
    const zip = recipeKeeperZip64({
      'recipes.html': strToU8(RECIPE_HTML),
    })
    const broken = zip.slice()
    const view = new DataView(broken.buffer, broken.byteOffset, broken.byteLength)
    const directoryOffset = view.getUint32(broken.length - 6, true)
    const nameLen = view.getUint16(directoryOffset + 28, true)
    broken[directoryOffset + 46 + nameLen] = 0x99
    expect(() => readRecipeKeeperZip(broken)).toThrow(/Zip64 size extra field is missing/)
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

function recipeKeeperZip64(files: Record<string, Uint8Array>): Uint8Array {
  const encoder = new TextEncoder()
  const locals: Uint8Array[] = []
  const centrals: Uint8Array[] = []
  let offset = 0

  for (const [name, data] of Object.entries(files)) {
    const nameBytes = encoder.encode(name)
    const compressed = deflateSync(data)
    const crc = crc32(data)
    const extra = zip64Extra(data.byteLength, compressed.byteLength)
    const local = new Uint8Array(30 + nameBytes.length + extra.length + compressed.length)
    const localView = new DataView(local.buffer)
    localView.setUint32(0, 0x04034b50, true)
    localView.setUint16(4, 45, true)
    localView.setUint16(6, 0x800, true)
    localView.setUint16(8, 8, true)
    localView.setUint32(14, crc, true)
    localView.setUint32(18, 0xffffffff, true)
    localView.setUint32(22, 0xffffffff, true)
    localView.setUint16(26, nameBytes.length, true)
    localView.setUint16(28, extra.length, true)
    local.set(nameBytes, 30)
    local.set(extra, 30 + nameBytes.length)
    local.set(compressed, 30 + nameBytes.length + extra.length)
    locals.push(local)

    const central = new Uint8Array(46 + nameBytes.length + extra.length)
    const centralView = new DataView(central.buffer)
    centralView.setUint32(0, 0x02014b50, true)
    centralView.setUint16(4, 45, true)
    centralView.setUint16(6, 45, true)
    centralView.setUint16(8, 0x800, true)
    centralView.setUint16(10, 8, true)
    centralView.setUint32(16, crc, true)
    centralView.setUint32(20, 0xffffffff, true)
    centralView.setUint32(24, 0xffffffff, true)
    centralView.setUint16(28, nameBytes.length, true)
    centralView.setUint16(30, extra.length, true)
    centralView.setUint32(42, offset, true)
    central.set(nameBytes, 46)
    central.set(extra, 46 + nameBytes.length)
    centrals.push(central)
    offset += local.length
  }

  const directorySize = centrals.reduce((sum, entry) => sum + entry.length, 0)
  const eocd = new Uint8Array(22)
  const eocdView = new DataView(eocd.buffer)
  eocdView.setUint32(0, 0x06054b50, true)
  eocdView.setUint16(8, locals.length, true)
  eocdView.setUint16(10, locals.length, true)
  eocdView.setUint32(12, directorySize, true)
  eocdView.setUint32(16, offset, true)

  const zip = new Uint8Array(offset + directorySize + eocd.length)
  let cursor = 0
  for (const local of locals) {
    zip.set(local, cursor)
    cursor += local.length
  }
  for (const central of centrals) {
    zip.set(central, cursor)
    cursor += central.length
  }
  zip.set(eocd, cursor)
  return zip
}

function zip64Extra(uncompressedSize: number, compressedSize: number): Uint8Array {
  const extra = new Uint8Array(20)
  const view = new DataView(extra.buffer)
  view.setUint16(0, 0x0001, true)
  view.setUint16(2, 16, true)
  view.setUint32(4, uncompressedSize, true)
  view.setUint32(8, 0, true)
  view.setUint32(12, compressedSize, true)
  view.setUint32(16, 0, true)
  return extra
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const value of bytes) {
    crc ^= value
    for (let i = 0; i < 8; i++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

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
