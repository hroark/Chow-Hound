import { decodeEntities, stripTags } from './entities.ts'
import { parseIsoDurationMinutes } from './duration.ts'

export type ParsedRecipe = {
  recipeId: string
  name: string
  isFavorite: boolean
  rating: number | null
  categories: string[]
  sourceUrl: string | null
  sourceText: string | null
  servings: string | null
  prepMinutes: number | null
  cookMinutes: number | null
  ingredients: string
  directions: string
}

export type FailedRecipe = {
  recipeId: string | null
  name: string | null
  reason: string
}

export type ParseResult = {
  recipes: ParsedRecipe[]
  failed: FailedRecipe[]
}

export function parseRecipesHtml(html: string): ParseResult {
  const chunks = html.split(/<div\s+class="recipe-details">/i).slice(1)
  const recipes: ParsedRecipe[] = []
  const failed: FailedRecipe[] = []

  for (const chunk of chunks) {
    const recipeId = metaContent(chunk, 'recipeId')
    const rawName = innerHtml(chunk, /<h2\b[^>]*itemprop=["']?name["']?[^>]*>([\s\S]*?)<\/h2>/i)
    const name = rawName ? stripTags(rawName) : ''
    if (!recipeId || !name) {
      failed.push({
        recipeId: recipeId || null,
        name: name || null,
        reason: !recipeId ? 'Missing recipeId' : 'Missing name',
      })
      continue
    }

    const favoriteRaw = (metaContent(chunk, 'recipeIsFavourite') ?? 'False').toLowerCase()
    const ratingRaw = metaContent(chunk, 'recipeRating')
    const ratingNum = ratingRaw === null || ratingRaw === '' ? null : Number(ratingRaw)
    const categories = uniqueTags([
      ...metaContents(chunk, 'recipeCategory'),
      ...metaContents(chunk, 'recipeCourse'),
      ...collectionNames(chunk),
    ])
    const source = parseSource(chunk)
    const servingsRaw = innerHtml(chunk, /itemprop=["']?recipeYield["']?[^>]*>([\s\S]*?)<\/span>/i)
    const servings = servingsRaw ? stripTags(servingsRaw) || null : null
    const prepHuman = labeledSpan(chunk, 'Preparation time:')
    const cookHuman = labeledSpan(chunk, 'Cooking time:')

    recipes.push({
      recipeId: recipeId.toLowerCase(),
      name,
      isFavorite: favoriteRaw === 'true',
      rating: ratingNum !== null && Number.isFinite(ratingNum) ? ratingNum : null,
      categories,
      sourceUrl: source.url,
      sourceText: source.text,
      servings,
      prepMinutes: parseIsoDurationMinutes(metaContent(chunk, 'prepTime'), prepHuman),
      cookMinutes: parseIsoDurationMinutes(metaContent(chunk, 'cookTime'), cookHuman),
      ingredients: paragraphLines(chunk, /class="recipe-ingredients"[\s\S]*?>([\s\S]*?)<\/div>/i),
      directions: paragraphLines(chunk, /itemprop=["']?recipeDirections["']?[^>]*>([\s\S]*?)<\/div>/i),
    })
  }

  return { recipes, failed }
}

function metaContent(chunk: string, itemprop: string): string | null {
  const quoted = new RegExp(
    `<meta\\b[^>]*content=(["'])(.*?)\\1[^>]*itemprop=(["']?)${itemprop}\\3[^>]*>`,
    'i',
  )
  const quotedFlip = new RegExp(
    `<meta\\b[^>]*itemprop=(["']?)${itemprop}\\1[^>]*content=(["'])(.*?)\\2[^>]*>`,
    'i',
  )
  const first = quoted.exec(chunk)
  if (first) return decodeEntities(first[2]).trim()
  const second = quotedFlip.exec(chunk)
  if (second) return decodeEntities(second[3]).trim()
  return null
}

function metaContents(chunk: string, itemprop: string): string[] {
  const values: string[] = []
  const re = new RegExp(
    `<meta\\b[^>]*(?:content=(["'])(.*?)\\1[^>]*itemprop=(["']?)${itemprop}\\3|itemprop=(["']?)${itemprop}\\4[^>]*content=(["'])(.*?)\\5)[^>]*>`,
    'gi',
  )
  let match: RegExpExecArray | null
  while ((match = re.exec(chunk))) {
    const value = decodeEntities(match[2] ?? match[6] ?? '').trim()
    if (value) values.push(value)
  }
  return values
}

function innerHtml(chunk: string, re: RegExp): string | null {
  const match = re.exec(chunk)
  return match ? match[1] : null
}

function labeledSpan(chunk: string, label: string): string {
  const re = new RegExp(`${label}\\s*<span>([\\s\\S]*?)<\\/span>`, 'i')
  const match = re.exec(chunk)
  return match ? stripTags(match[1]) : ''
}

function parseSource(chunk: string): { url: string | null; text: string | null } {
  const span = innerHtml(chunk, /itemprop=["']?recipeSource["']?[^>]*>([\s\S]*?)<\/span>/i)
  if (span === null) return { url: null, text: null }
  const href = /<a\b[^>]*href=(["'])(.*?)\1/i.exec(span)
  if (href) {
    const url = decodeEntities(href[2]).trim()
    const text = stripTags(span) || url
    if (/^https?:\/\//i.test(url)) return { url, text }
    return { url: null, text: text || url || null }
  }
  const text = stripTags(span)
  return { url: null, text: text || null }
}

function paragraphLines(chunk: string, container: RegExp): string {
  const block = innerHtml(chunk, container)
  if (!block) return ''
  const lines: string[] = []
  const re = /<p\b[^>]*>([\s\S]*?)<\/p>/gi
  let match: RegExpExecArray | null
  while ((match = re.exec(block))) {
    const line = stripTags(match[1])
    if (line) lines.push(line)
  }
  return lines.join('\n')
}

function collectionNames(chunk: string): string[] {
  const match = /Collections:\s*<span>([\s\S]*?)<\/span>/i.exec(chunk)
  if (!match) return []
  return stripTags(match[1])
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
}

function uniqueTags(names: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const name of names) {
    const trimmed = name.trim()
    const key = trimmed.toLowerCase()
    if (!trimmed || seen.has(key)) continue
    seen.add(key)
    out.push(trimmed)
  }
  return out
}
