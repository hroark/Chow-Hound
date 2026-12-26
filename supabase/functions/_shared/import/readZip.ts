import { inflateSync } from 'npm:fflate@0.8.2'
import { parseRecipesHtml, type ParseResult } from './parseHtml.ts'
import {
  MAX_EXTRACTED_BYTES,
  MAX_ZIP_BYTES,
  assertSafeZipEntries,
  isRecipeImagePath,
  type ZipEntryInfo,
} from './zipSafety.ts'

export type ZipImportRead = ParseResult & {
  imageFilesIgnored: number
  htmlFound: boolean
}

const LOCAL_FILE_HEADER = 0x04034b50
const CENTRAL_DIRECTORY_HEADER = 0x02014b50
const END_OF_CENTRAL_DIRECTORY = 0x06054b50
const ZIP64_END_OF_CENTRAL_DIRECTORY = 0x06064b50
const ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR = 0x07064b50
const ZIP64_EXTRA_ID = 0x0001
const ZIP64_SENTINEL_32 = 0xffffffff
const ZIP64_SENTINEL_16 = 0xffff
const STORED = 0
const DEFLATED = 8

type ZipEntry = ZipEntryInfo & {
  compression: number
  compressedSize: number
  localHeaderOffset: number
}

export function readRecipeKeeperZip(bytes: Uint8Array): ZipImportRead {
  if (bytes.byteLength > MAX_ZIP_BYTES) {
    throw new Error('Zip is larger than the 80 MB upload limit.')
  }

  const entries = readCentralDirectory(bytes)
  assertSafeZipEntries(entries)

  const htmlEntry = entries.find((entry) => entry.name === 'recipes.html')
  if (!htmlEntry) {
    throw new Error('Zip is missing recipes.html at the archive root.')
  }

  const htmlBytes = readEntryBytes(bytes, htmlEntry)
  const imageFilesIgnored = entries.filter((entry) => isRecipeImagePath(entry.name)).length
  const html = new TextDecoder('utf-8').decode(htmlBytes)
  const parsed = parseRecipesHtml(html)
  return { ...parsed, imageFilesIgnored, htmlFound: true }
}

function readCentralDirectory(bytes: Uint8Array): ZipEntry[] {
  const eocd = findEndOfCentralDirectory(bytes)
  let entryCount = u16(bytes, eocd + 10)
  let directorySize = u32(bytes, eocd + 12)
  let directoryOffset = u32(bytes, eocd + 16)

  if (
    entryCount === ZIP64_SENTINEL_16 ||
    directorySize === ZIP64_SENTINEL_32 ||
    directoryOffset === ZIP64_SENTINEL_32
  ) {
    const zip64 = readZip64Directory(bytes, eocd)
    entryCount = zip64.entryCount
    directorySize = zip64.directorySize
    directoryOffset = zip64.directoryOffset
  }

  if (directoryOffset + directorySize > bytes.byteLength) {
    throw new Error('Zip central directory is truncated.')
  }

  const entries: ZipEntry[] = []
  let offset = directoryOffset
  for (let i = 0; i < entryCount; i++) {
    if (offset + 46 > bytes.byteLength || u32(bytes, offset) !== CENTRAL_DIRECTORY_HEADER) {
      throw new Error('Zip central directory is invalid.')
    }
    const compression = u16(bytes, offset + 10)
    let compressedSize = u32(bytes, offset + 20)
    let uncompressedSize = u32(bytes, offset + 24)
    const nameLen = u16(bytes, offset + 28)
    const extraLen = u16(bytes, offset + 30)
    const commentLen = u16(bytes, offset + 32)
    let localHeaderOffset = u32(bytes, offset + 42)
    const nameStart = offset + 46
    const extraStart = nameStart + nameLen
    const next = extraStart + extraLen + commentLen
    if (next > bytes.byteLength) {
      throw new Error('Zip central directory is truncated.')
    }

    const name = decodeZipName(bytes.subarray(nameStart, nameStart + nameLen))
    if (
      compressedSize === ZIP64_SENTINEL_32 ||
      uncompressedSize === ZIP64_SENTINEL_32 ||
      localHeaderOffset === ZIP64_SENTINEL_32
    ) {
      const zip64 = readZip64Extra(bytes, extraStart, extraLen, {
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
      })
      compressedSize = zip64.compressedSize
      uncompressedSize = zip64.uncompressedSize
      localHeaderOffset = zip64.localHeaderOffset
    }

    entries.push({
      name,
      uncompressedSize,
      compressedSize,
      compression,
      localHeaderOffset,
    })
    offset = next
  }
  return entries
}

function readEntryBytes(bytes: Uint8Array, entry: ZipEntry): Uint8Array {
  if (entry.uncompressedSize > MAX_EXTRACTED_BYTES) {
    throw new Error('Extracted zip is larger than the allowed size.')
  }
  if (entry.localHeaderOffset + 30 > bytes.byteLength || u32(bytes, entry.localHeaderOffset) !== LOCAL_FILE_HEADER) {
    throw new Error('Zip local header is invalid.')
  }
  const nameLen = u16(bytes, entry.localHeaderOffset + 26)
  const extraLen = u16(bytes, entry.localHeaderOffset + 28)
  const dataStart = entry.localHeaderOffset + 30 + nameLen + extraLen
  const dataEnd = dataStart + entry.compressedSize
  if (dataEnd > bytes.byteLength) {
    throw new Error('Zip entry data is truncated.')
  }
  const compressed = bytes.subarray(dataStart, dataEnd)
  if (entry.compression === STORED) {
    if (compressed.byteLength !== entry.uncompressedSize) {
      throw new Error('Zip stored entry size does not match.')
    }
    return compressed.slice()
  }
  if (entry.compression === DEFLATED) {
    return inflateSync(compressed, { out: new Uint8Array(entry.uncompressedSize) })
  }
  throw new Error(`Zip compression method ${entry.compression} is not supported.`)
}

function findEndOfCentralDirectory(bytes: Uint8Array): number {
  const min = Math.max(0, bytes.byteLength - 22 - 65535)
  for (let i = bytes.byteLength - 22; i >= min; i--) {
    if (u32(bytes, i) === END_OF_CENTRAL_DIRECTORY) return i
  }
  throw new Error('Zip is missing an end of central directory record.')
}

function readZip64Directory(bytes: Uint8Array, eocd: number): {
  entryCount: number
  directorySize: number
  directoryOffset: number
} {
  const locator = eocd - 20
  if (locator < 0 || u32(bytes, locator) !== ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR) {
    throw new Error('Zip64 directory locator is missing.')
  }
  const zip64Offset = u64(bytes, locator + 8)
  if (zip64Offset + 56 > bytes.byteLength || u32(bytes, zip64Offset) !== ZIP64_END_OF_CENTRAL_DIRECTORY) {
    throw new Error('Zip64 end of central directory is invalid.')
  }
  return {
    entryCount: u64(bytes, zip64Offset + 32),
    directorySize: u64(bytes, zip64Offset + 40),
    directoryOffset: u64(bytes, zip64Offset + 48),
  }
}

function readZip64Extra(
  bytes: Uint8Array,
  extraStart: number,
  extraLen: number,
  sizes: { compressedSize: number; uncompressedSize: number; localHeaderOffset: number },
): { compressedSize: number; uncompressedSize: number; localHeaderOffset: number } {
  const extraEnd = extraStart + extraLen
  let offset = extraStart
  while (offset + 4 <= extraEnd) {
    const id = u16(bytes, offset)
    const size = u16(bytes, offset + 2)
    const data = offset + 4
    if (data + size > extraEnd) {
      throw new Error('Zip extra field is truncated.')
    }
    if (id === ZIP64_EXTRA_ID) {
      let cursor = data
      let uncompressedSize = sizes.uncompressedSize
      let compressedSize = sizes.compressedSize
      let localHeaderOffset = sizes.localHeaderOffset
      if (uncompressedSize === ZIP64_SENTINEL_32) {
        uncompressedSize = readZip64Field(bytes, cursor, data + size)
        cursor += 8
      }
      if (compressedSize === ZIP64_SENTINEL_32) {
        compressedSize = readZip64Field(bytes, cursor, data + size)
        cursor += 8
      }
      if (localHeaderOffset === ZIP64_SENTINEL_32) {
        localHeaderOffset = readZip64Field(bytes, cursor, data + size)
      }
      return { compressedSize, uncompressedSize, localHeaderOffset }
    }
    offset = data + size
  }
  throw new Error('Zip64 size extra field is missing.')
}

function readZip64Field(bytes: Uint8Array, offset: number, end: number): number {
  if (offset + 8 > end) {
    throw new Error('Zip64 extra field is truncated.')
  }
  return u64(bytes, offset)
}

function decodeZipName(bytes: Uint8Array): string {
  return new TextDecoder('utf-8').decode(bytes)
}

function u16(bytes: Uint8Array, offset: number): number {
  return bytes[offset]! | (bytes[offset + 1]! << 8)
}

function u32(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset]! |
      (bytes[offset + 1]! << 8) |
      (bytes[offset + 2]! << 16) |
      (bytes[offset + 3]! << 24)) >>>
    0
  )
}

function u64(bytes: Uint8Array, offset: number): number {
  const low = u32(bytes, offset)
  const high = u32(bytes, offset + 4)
  if (high > 0x1fffff) {
    throw new Error('Zip64 value is too large.')
  }
  return high * 0x1_0000_0000 + low
}
