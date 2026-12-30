import { decodeEntities } from './import/entities.ts'

/** Exact fraction, so 1/3 + 2/3 is 1. */
type Fraction = { n: number; d: number }
type Range = { low: Fraction; high: Fraction }
type Unit = { name: string; plural: string; family: string; size: Fraction }

type Parsed = {
  amount: Range | null
  units: Unit[]
  name: string
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b)
}

function frac(n: number, d = 1): Fraction {
  const by = gcd(n, d) || 1
  return { n: n / by, d: d / by }
}

const ONE = frac(1)
const add = (a: Fraction, b: Fraction) => frac(a.n * b.d + b.n * a.d, a.d * b.d)
const times = (a: Fraction, b: Fraction) => frac(a.n * b.n, a.d * b.d)
const over = (a: Fraction, b: Fraction) => frac(a.n * b.d, a.d * b.n)
const isMoreThanOne = (a: Fraction) => a.n > a.d

/** Units in one family convert into each other. Every other unit only adds to itself. */
const MEASURES: [name: string, plural: string, family: string, size: Fraction, spellings: string][] = [
  ['tsp', 'tsp', 'volume', frac(1), 'teaspoon teaspoons tsp tsps'],
  ['tbsp', 'tbsp', 'volume', frac(3), 'tablespoon tablespoons tbsp tbsps tbs tbl tblsp'],
  ['fl oz', 'fl oz', 'volume', frac(6), 'floz'],
  ['cup', 'cups', 'volume', frac(48), 'cup cups c'],
  ['pint', 'pints', 'volume', frac(96), 'pint pints pt pts'],
  ['quart', 'quarts', 'volume', frac(192), 'quart quarts qt qts'],
  ['gallon', 'gallons', 'volume', frac(768), 'gallon gallons gal'],
  ['oz', 'oz', 'weight', frac(1), 'ounce ounces oz ozs'],
  ['lb', 'lb', 'weight', frac(16), 'pound pounds lb lbs'],
  ['ml', 'ml', 'metric volume', frac(1), 'milliliter milliliters millilitre millilitres ml'],
  ['l', 'l', 'metric volume', frac(1000), 'liter liters litre litres l'],
  ['g', 'g', 'metric weight', frac(1), 'gram grams g'],
  ['kg', 'kg', 'metric weight', frac(1000), 'kilogram kilograms kg'],
]
const COUNTED: [name: string, plural: string, spellings: string][] = [
  ['bag', 'bags', 'bag bags'],
  ['bottle', 'bottles', 'bottle bottles'],
  ['box', 'boxes', 'box boxes'],
  ['bunch', 'bunches', 'bunch bunches'],
  ['can', 'cans', 'can cans'],
  ['clove', 'cloves', 'clove cloves'],
  ['container', 'containers', 'container containers'],
  ['dash', 'dashes', 'dash dashes'],
  ['envelope', 'envelopes', 'envelope envelopes'],
  ['handful', 'handfuls', 'handful handfuls'],
  ['head', 'heads', 'head heads'],
  ['jar', 'jars', 'jar jars'],
  ['loaf', 'loaves', 'loaf loaves'],
  ['package', 'packages', 'package packages pkg pkgs pack packs'],
  ['packet', 'packets', 'packet packets'],
  ['pinch', 'pinches', 'pinch pinches'],
  ['slice', 'slices', 'slice slices'],
  ['sprig', 'sprigs', 'sprig sprigs'],
  ['stalk', 'stalks', 'stalk stalks'],
  ['stick', 'sticks', 'stick sticks'],
  ['tube', 'tubes', 'tube tubes'],
]

const UNITS = new Map<string, Unit>()
for (const [name, plural, family, size, spellings] of MEASURES) {
  for (const word of spellings.split(' ')) UNITS.set(word, { name, plural, family, size })
}
for (const [name, plural, spellings] of COUNTED) {
  for (const word of spellings.split(' ')) UNITS.set(word, { name, plural, family: name, size: frac(1) })
}

const VULGAR: Record<string, string> = {
  '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5',
  '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8',
}

const NUMBER = String.raw`(?:\d+(?:\s+|-)\d+\/\d+|\d+\/\d+|\d+\.\d+|\.\d+|\d+)`
const AMOUNT = new RegExp(String.raw`^(${NUMBER})(?:\s*(?:-|to|or)\s*(${NUMBER}))?(?![\d/])\s*`, 'i')

function toFraction(text: string): Fraction | null {
  const mixed = /^(?:(\d+)[\s-]+)?(\d+)\/(\d+)$/.exec(text)
  if (mixed) {
    const d = Number(mixed[3])
    return d === 0 ? null : frac(Number(mixed[1] ?? 0) * d + Number(mixed[2]), d)
  }
  const decimals = (text.split('.')[1] ?? '').length
  return frac(Math.round(Number(text) * 10 ** decimals), 10 ** decimals)
}

function tidy(line: string): string {
  return decodeEntities(line)
    .replace(/\s*([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/g, (_, char: string) => ` ${VULGAR[char]}`)
    .replace(/⁄/g, '/')
    .replace(/[‐-―−]/g, '-')
    .replace(/^[\s•*·▢☐-]+/, '')
    .replace(/^(?:optional:|some\b)\s*/i, '')
    .replace(/(?:…|\.{3}).*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const CUT = 'chopped|diced|minced|sliced|cubed|shredded|grated|crushed|mashed|melted|softened|beaten|drained|rinsed|thawed|divided|juiced|zested|peeled|seeded|cored|pitted|trimmed|halved|quartered|warmed|separated|marinated|grilled|broken|cut|cooked'
const HOW = 'finely|freshly|roughly|coarsely|thinly|lightly|very|well|and|or|then'
/** Text after a comma that says how it is cut or used, which does not change what to buy. */
const AFTER_COMMA = new RegExp(String.raw`^(?:(?:${HOW})\s+)*(?:(?:${CUT})(?=$| (?:and|or|into|in|across|with|to|on|from|for|if|crosswise|lengthwise|thin|\S+ly)\b)|(?:(?:at )?room temperature|(?:more )?to taste|optional|for|plus more|more|preferably|about)\b)|\b(?:trimmed|removed|reserved)$`, 'i')
const AT_END = new RegExp(String.raw`\s+(?:(?:(?:${HOW})\s+)*(?:${CUT})|to taste|for (?:garnish|serving))$`, 'i')
/** "Diced tomatoes" and "sliced almonds" are bought that way, so those words stay. */
const AT_START = /^(?:(?:finely|roughly|coarsely|freshly) )?(?:chopped|diced|minced|melted|softened|beaten|cubed) (?!(?:\S+ )?tomato)/i
const NOTE = /\s*\([^()]*\)/

const SIZES = 'oz|ounces?|lbs?|pounds?|g|grams?|ml'
const SIZE = String.raw`\d+(?:\.\d+)?(?:[ -]\d+\/\d+)?[ -]?(?:${SIZES})\b\.?`
const SIZE_FIRST = new RegExp(String.raw`^(?:\((\d[^()]*?)\)|(${SIZE}))\s*([a-z]+)\b\.?\s*`, 'i')
const SIZE_AND_CONTAINER = new RegExp(String.raw`^\((${SIZE}) ?([a-z]+)\)\s*`, 'i')
const SIZE_AFTER = new RegExp(String.raw`^\((${SIZE})\)\s*`, 'i')
const CONTAINERS = new Set(['bag', 'bottle', 'box', 'can', 'container', 'envelope', 'jar', 'package', 'packet', 'tube'])

function container(size: string, word: string): Unit | undefined {
  const unit = UNITS.get(word.toLowerCase())
  if (!unit || !CONTAINERS.has(unit.name)) return undefined
  const label = `(${shortSize(size)})`
  return { name: `${label} ${unit.name}`, plural: `${label} ${unit.plural}`, family: `${label} ${unit.name}`, size: ONE }
}

function takeAmount(text: string): { amount: Range; rest: string } | null {
  const match = AMOUNT.exec(text)
  const low = match && toFraction(match[1])
  const high = match?.[2] ? toFraction(match[2]) : low
  if (!match || !low || !high) return null
  return { amount: { low, high }, rest: text.slice(match[0].length) }
}

/** "1 (14 oz) can" and "1 14-oz can" keep their size, so different sizes are not added together. */
function takeUnit(text: string): { unit: Unit; rest: string } | null {
  const start = text.replace(/^(?:heaping|scant|generous|level|rounded)\s+/i, '')
  const sized = SIZE_FIRST.exec(start)
  const sizedUnit = sized && container(sized[1] ?? sized[2], sized[3])
  if (sized && sizedUnit) return { unit: sizedUnit, rest: start.slice(sized[0].length) }
  const inside = SIZE_AND_CONTAINER.exec(start)
  const insideUnit = inside && container(inside[1], inside[2])
  if (inside && insideUnit) return { unit: insideUnit, rest: start.slice(inside[0].length) }

  const only = SIZE_AFTER.exec(start)
  if (only) {
    const label = `(${shortSize(only[1])})`
    return { unit: { name: label, plural: label, family: label, size: ONE }, rest: start.slice(only[0].length) }
  }

  const word = /^(fl(?:uid|\.)?\s*(?:oz|ounces?)|[a-z]+)\b\.?\s*/i.exec(start)
  const unit = word ? findUnit(word[1]) : undefined
  if (!word || !unit || start.length === word[0].length) return null
  // Drops a second measure, as in "1/4 cup/50g butter".
  const rest = start.slice(word[0].length).replace(/^\/\s*\d+(?:\.\d+)?\s*(?:g|kg|ml|l|oz)\b\.?\s*/i, '')
  const after = SIZE_AFTER.exec(rest)
  const afterUnit = after && container(after[1], word[1])
  if (after && afterUnit) return { unit: afterUnit, rest: rest.slice(after[0].length) }
  return { unit, rest: rest.replace(/^of\s+/i, '') }
}

function scale(amount: Range, unit: Unit | null): Range {
  return unit ? { low: times(amount.low, unit.size), high: times(amount.high, unit.size) } : amount
}

const sum = (a: Range, b: Range): Range => ({ low: add(a.low, b.low), high: add(a.high, b.high) })

/** The amount is in the unit family's base size, such as teaspoons for volume. */
function parseLine(raw: string): Parsed | null {
  let rest = tidy(raw)
  // A heading such as "For the sauce:" is not an ingredient.
  if (!rest || rest.endsWith(':')) return null
  // "Pinch of salt" and "11 ounce bag chips" both mean one.
  rest = rest.replace(/^(?:an? )?(?=(?:pinch|dash|handful)\b)/i, '1 ')
  const bare = SIZE_FIRST.exec(rest)
  if (bare?.[2] && container(bare[2], bare[3])) rest = `1 ${rest}`

  const taken = takeAmount(rest)
  if (!taken) {
    // Some recipes have their directions pasted in with the ingredients.
    if (rest.length > 80 && /[a-z]\. [A-Z]/.test(rest)) return null
    return { amount: null, units: [], name: cleanName(rest, false) }
  }
  rest = taken.rest.replace(/^(?:extra[- ]large|large|medium|small)\s+(?!(?:can|jar|package|packet|bag|box|bottle|container|envelope)s?\b)/i, '')
  let unit = takeUnit(rest)
  if (!unit) {
    const name = cleanName(rest, false)
    const cloves = /^(.*garlic) cloves?$/i.exec(name)
    const clove = UNITS.get('clove')
    if (cloves && clove) return { amount: taken.amount, units: [clove], name: cloves[1] }
    return { amount: taken.amount, units: [], name }
  }

  let amount = scale(taken.amount, unit.unit)
  const units = [unit.unit]
  // "1 tbsp + 2 tsp lemon juice"
  const more = /^(?:\+|plus)\s*(?=\d)/i.exec(unit.rest)
  const second = more && takeAmount(unit.rest.slice(more[0].length))
  const secondUnit = second && takeUnit(second.rest)
  if (second && secondUnit && secondUnit.unit.family === unit.unit.family) {
    amount = sum(amount, scale(second.amount, secondUnit.unit))
    units.push(secondUnit.unit)
    unit = secondUnit
  }
  return { amount, units, name: cleanName(unit.rest, CONTAINERS.has(units[0].name) || units[0].name.startsWith('(')) }
}

function findUnit(word: string): Unit | undefined {
  if (word === 'T') return UNITS.get('tbsp')
  if (word === 't') return UNITS.get('tsp')
  if (/^fl.*o/i.test(word)) return UNITS.get('floz')
  return UNITS.get(word.toLowerCase())
}

function shortSize(size: string): string {
  return size.toLowerCase().replace(/[ -]*(?:ounces?|oz)\b\.?/g, ' oz').replace(/[ -]*(?:pounds?|lbs?)\b\.?/g, ' lb').trim()
}

/** Leaves what to buy, without how to cut it or notes in parentheses. */
function cleanName(text: string, inContainer: boolean): string {
  let name = text
  while (NOTE.test(name)) name = name.replace(NOTE, '')
  const parts = name.trim().split(/\s*,\s*/).filter(Boolean)
  // Works back from the end, so "chips, shredded cheddar, for serving" keeps the cheddar.
  while (parts.length > 1 && AFTER_COMMA.test(parts[parts.length - 1])) parts.pop()
  name = parts.join(', ')
  while (AT_END.test(name)) name = name.replace(AT_END, '')
  if (!inContainer) name = name.replace(AT_START, '').replace(/^fresh (?:chopped|minced|diced) /i, 'fresh ')
  name = name.replace(/^(?:freshly|(?:lightly |firmly )?packed) /i, '').replace(/^ground (?=black pepper$)/i, '').trim()
  return name.charAt(0).toUpperCase() + name.slice(1)
}

function singular(word: string): string {
  if (word.length < 4 || /(?:ss|us|is)$/.test(word)) return word
  if (/(?:cook|brown|vegg)ies$/.test(word)) return word.slice(0, -1)
  if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`
  if (word.endsWith('leaves')) return `${word.slice(0, -6)}leaf`
  if (word.endsWith('loaves')) return `${word.slice(0, -6)}loaf`
  if (/(?:oes|ches|shes|xes|sses)$/.test(word)) return word.slice(0, -2)
  return word.endsWith('s') ? word.slice(0, -1) : word
}

function plural(word: string): string {
  if (singular(word.toLowerCase()) !== word.toLowerCase()) return word
  if (/[^aeiou]y$/i.test(word)) return `${word.slice(0, -1)}ies`
  if (/(?:tomato|potato|ch|sh|x|ss)$/i.test(word)) return `${word}es`
  if (/leaf$/i.test(word)) return `${word.slice(0, -1)}ves`
  if (/loaf$/i.test(word)) return `${word.slice(0, -1)}ves`
  return /[a-z]$/i.test(word) && !/s$/i.test(word) ? `${word}s` : word
}

const nameKey = (name: string) => name.toLowerCase().replace(/,/g, '').replace(/\p{L}+/gu, singular)

function formatFraction({ n, d }: Fraction): string {
  if (d > 16) return String(Number((n / d).toFixed(2)))
  const whole = Math.floor(n / d)
  const part = n % d
  if (part === 0) return String(whole)
  return whole > 0 ? `${whole} ${part}/${d}` : `${part}/${d}`
}

function formatAmount(amount: Range): string {
  const low = formatFraction(amount.low)
  const high = formatFraction(amount.high)
  return low === high ? low : `${low}–${high}`
}

const isMeasurable = (value: Fraction) => value.d <= 4 && value.n * 4 >= value.d

/** The largest unit the recipes used that gives a measurable amount, such as 1 1/4 cups. */
function bestUnit(total: Range, units: Unit[]): Unit | undefined {
  if (units.length === 1) return units[0]
  return [...units]
    .sort((a, b) => over(b.size, a.size).n - over(b.size, a.size).d)
    .find((unit, index, all) => {
      const amounts = [over(total.low, unit.size), over(total.high, unit.size)]
      const tooMany = index > 0 && !isMoreThanOne(over(all[index - 1].size, total.low))
      return !tooMany && amounts.every((amount) => isMeasurable(amount) && (unit.name !== 'tbsp' || amount.d !== 3))
    })
}

/** 22 teaspoons is 1/4 cup + 3 tbsp + 1 tsp. */
function splitVolume(total: Fraction): string {
  const parts: string[] = []
  let left = total
  for (const [name, step] of [['cup', 12], ['tbsp', 3]] as const) {
    const steps = Math.floor(left.n / (left.d * step))
    const amount = name === 'cup' ? frac(steps, 4) : frac(steps)
    if (steps > 0) parts.push(`${formatFraction(amount)} ${name === 'cup' && isMoreThanOne(amount) ? 'cups' : name}`)
    left = add(left, frac(-steps * step))
  }
  if (left.n > 0) parts.push(`${formatFraction(left)} tsp`)
  return parts.join(' + ')
}

const LAST_WORD = /^([^,(]*?)(\p{L}+)(?=\s*(?:[,(]|$))/iu

type Group = { sortName: string; names: string[]; manyNames: string[]; units: Unit[]; total: Range | null }

function formatGroup(group: Group): string {
  const { names, units, total } = group
  if (!total) return names[0]
  if (units.length > 0) {
    const unit = bestUnit(total, units)
    const isExact = over(total.low, total.high).n === over(total.low, total.high).d
    if (!unit && units[0].family === 'volume' && isExact) return `${splitVolume(total.low)} ${names[0]}`
    const shown = unit ?? units.reduce((a, b) => (isMoreThanOne(over(a.size, b.size)) ? b : a))
    const amount = { low: over(total.low, shown.size), high: over(total.high, shown.size) }
    return `${formatAmount(amount)} ${isMoreThanOne(amount.high) ? shown.plural : shown.name} ${names[0]}`
  }
  return `${formatAmount(total)} ${countedName(group, isMoreThanOne(total.high))}`
}

/** Follows how the recipes wrote it for one or for several, and only adds the plural when none did. */
function countedName({ names, manyNames }: Group, many: boolean): string {
  const written = many ? manyNames[0] : names.find((name) => !manyNames.includes(name))
  if (written) return written
  return many ? names[0].replace(LAST_WORD, (_, before: string, word: string) => before + plural(word)) : names[0]
}

/** One shopping list from the ingredients of several recipes, in alphabetical order by ingredient. */
export function combineIngredients(recipes: string[]): string[] {
  const groups = new Map<string, Group>()
  for (const line of recipes.flatMap((recipe) => recipe.split(/\r?\n/))) {
    const item = parseLine(line)
    if (!item || !item.name) continue
    const measure = item.amount ? (item.units[0]?.family ?? 'count') : 'no amount'
    const key = `${nameKey(item.name)}|${measure}`
    const group = groups.get(key) ?? { sortName: nameKey(item.name), names: [], manyNames: [], units: [], total: null }
    groups.set(key, group)
    if (!group.names.includes(item.name)) group.names.push(item.name)
    if (item.amount && isMoreThanOne(item.amount.high)) group.manyNames.push(item.name)
    for (const unit of item.units) {
      if (!group.units.some((known) => known.name === unit.name)) group.units.push(unit)
    }
    if (item.amount) group.total = group.total ? sum(group.total, item.amount) : item.amount
  }
  const sorted = [...groups.values()].sort((a, b) =>
    a.sortName.localeCompare(b.sortName, 'en') || Number(!a.total) - Number(!b.total))
  // "Butter" with no amount, beside "4 tbsp Butter", is some extra that a recipe did not measure.
  return sorted.map((group, index) =>
    !group.total && sorted[index - 1]?.sortName === group.sortName ? `${group.names[0]} (extra, no amount given)` : formatGroup(group))
}
