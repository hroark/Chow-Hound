import { unzipSync } from 'npm:fflate@0.8.2'
import { parseRecipesHtml, type ParseResult } from './parseHtml.ts'
import {
  MAX_ZIP_BYTES,
  assertSafeZipEntries,
  isRecipeImagePath,
  type ZipEntryInfo,
} from './zipSafety.ts'

export type ZipImportRead = ParseResult & {
  imageFilesIgnored: number
  htmlFound: boolean
}

export function readRecipeKeeperZip(bytes: Uint8Array): ZipImportRead {
  if (bytes.byteLength > MAX_ZIP_BYTES) {
    throw new Error('Zip is larger than the 80 MB upload limit.')
  }

  const files = unzipSync(bytes)
  const entries: ZipEntryInfo[] = Object.entries(files).map(([name, data]) => ({
    name,
    uncompressedSize: data.byteLength,
  }))
  assertSafeZipEntries(entries)

  const htmlBytes = files['recipes.html']
  if (!htmlBytes) {
    throw new Error('Zip is missing recipes.html at the archive root.')
  }

  const imageFilesIgnored = Object.keys(files).filter(isRecipeImagePath).length
  const html = new TextDecoder('utf-8').decode(htmlBytes)
  const parsed = parseRecipesHtml(html)
  return { ...parsed, imageFilesIgnored, htmlFound: true }
}
