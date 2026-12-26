export const MAX_ZIP_BYTES = 80 * 1024 * 1024
export const MAX_EXTRACTED_BYTES = 80 * 1024 * 1024
export const MAX_ZIP_FILES = 2000

export type ZipEntryInfo = {
  name: string
  uncompressedSize: number
}

export function normalizeZipPath(name: string): string {
  return name.replace(/\\/g, '/')
}

export function isUnsafeZipPath(name: string): boolean {
  if (!name || name.includes('\\') || name.includes('\0')) return true
  if (name.startsWith('/') || /^[a-zA-Z]:/.test(name)) return true
  const parts = normalizeZipPath(name).split('/')
  return parts.some((part) => part === '..')
}

export function assertSafeZipEntries(entries: ZipEntryInfo[]): void {
  if (entries.length > MAX_ZIP_FILES) {
    throw new Error(`Zip has too many files (limit ${MAX_ZIP_FILES}).`)
  }
  let extracted = 0
  for (const entry of entries) {
    if (isUnsafeZipPath(entry.name)) {
      throw new Error(`Zip entry is not allowed: ${entry.name}`)
    }
    extracted += entry.uncompressedSize
    if (extracted > MAX_EXTRACTED_BYTES) {
      throw new Error('Extracted zip is larger than the allowed size.')
    }
  }
}

export function isRecipeImagePath(name: string): boolean {
  const normalized = normalizeZipPath(name).toLowerCase()
  return normalized.startsWith('images/') && /\.(jpe?g|png|gif|webp)$/.test(normalized)
}
