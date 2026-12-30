import { formatChicagoShortDate } from '../shared/chicago.ts'
import { combineIngredients } from '../shared/ingredients.ts'
import type { ChosenMeal } from './round.ts'

/** One printed list: an underlined heading, then a line per item with an open circle to check off by pen. */
export type PrintSheet = {
  title: string
  boldTitle: boolean
  items: { name: string; note: string | null }[]
  /** Lines under the list. */
  footer: string[]
  fileName: string
}

export type MealIngredients = { id: string; ingredients: string | null }

export function mealSheet(meals: ChosenMeal[], votingClosedAt: string | null): PrintSheet {
  return {
    title: votingClosedAt ? `Meal List - ${formatChicagoShortDate(votingClosedAt)}` : 'Meal List',
    boldTitle: false,
    items: meals.map(({ name, note }) => ({ name, note })),
    footer: [],
    fileName: 'meal-list',
  }
}

/** One combined list for every chosen meal. Meals typed by hand have no ingredients, so the page names them at the end. */
export function ingredientSheet(meals: ChosenMeal[], details: MealIngredients[]): PrintSheet {
  const found = meals.map((meal) => ({
    name: meal.name,
    ingredients: details.find((detail) => detail.id === meal.mealId)?.ingredients?.trim() ?? '',
  }))
  const listed = found.filter((meal) => meal.ingredients)
  const missing = found.filter((meal) => !meal.ingredients)
  return {
    title: 'Ingredient List',
    boldTitle: true,
    items: combineIngredients(listed.map((meal) => meal.ingredients)).map((name) => ({ name, note: null })),
    footer: missing.length > 0 ? [`No ingredients saved for ${missing.map((meal) => meal.name).join('; ')}`] : [],
    fileName: 'ingredients',
  }
}

// US Letter at 200 dots per inch.
const PAGE = { width: 1700, height: 2200, margin: 130 }
const FAMILY = 'Calibri, Carlito, Helvetica, Arial, sans-serif'
const TITLE_FONT = `46px ${FAMILY}`
const TEXT_FONT = `40px ${FAMILY}`
const NOTE_FONT = `34px ${FAMILY}`
const CIRCLE_RADIUS = 16
const INDENT = 64

/**
 * A Chow Hound opened from the iPhone or iPad Home Screen. Recent iOS versions ignore
 * window.print() there, so the list goes through the share sheet, which has its own Print.
 */
export function printsThroughShareSheet(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  return nav.standalone === true && nav.maxTouchPoints > 0 && typeof nav.canShare === 'function'
}

/** Breaks text to fit a width, splitting words that are too long for one line, such as web addresses. */
export function wrapText(text: string, fits: (line: string) => boolean): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (fits(line ? `${line} ${word}` : word)) {
      line = line ? `${line} ${word}` : word
      continue
    }
    if (line) lines.push(line)
    line = ''
    for (const char of word) {
      if (line && !fits(line + char)) {
        lines.push(line)
        line = ''
      }
      line += char
    }
  }
  if (line) lines.push(line)
  return lines
}

export async function shareSheets(sheets: PrintSheet[]): Promise<void> {
  const pages = sheets.flatMap((sheet) => drawPages(sheet).map((canvas, index) => ({ canvas, name: `${sheet.fileName}-${index + 1}.png` })))
  const files = await Promise.all(pages.map(async ({ canvas, name }) => {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('Could not prepare the list for printing.')
    return new File([blob], name, { type: 'image/png' })
  }))
  if (!navigator.canShare({ files })) throw new Error('This device cannot print from the app. Open Chow Hound in Safari to print.')
  try {
    await navigator.share({ files })
  } catch (err) {
    // Closing the share sheet without printing is not a problem to report.
    if (!(err instanceof Error && err.name === 'AbortError')) throw err
  }
}

function drawPages(sheet: PrintSheet): HTMLCanvasElement[] {
  const pages: HTMLCanvasElement[] = []
  const width = PAGE.width - PAGE.margin * 2
  let y = 0

  function newPage(): CanvasRenderingContext2D {
    const canvas = document.createElement('canvas')
    canvas.width = PAGE.width
    canvas.height = PAGE.height
    const next = canvas.getContext('2d')
    if (!next) throw new Error('Could not prepare the list for printing.')
    next.fillStyle = 'white'
    next.fillRect(0, 0, PAGE.width, PAGE.height)
    next.fillStyle = 'black'
    next.textBaseline = 'top'
    pages.push(canvas)
    y = PAGE.margin
    return next
  }

  let ctx = newPage()
  const wrap = (text: string, font: string, indent = 0) => {
    ctx.font = font
    return wrapText(text, (line) => ctx.measureText(line).width <= width - indent)
  }
  const write = (lines: string[], font: string, lineHeight: number, indent = 0) => {
    ctx.font = font
    for (const line of lines) {
      ctx.fillText(line, PAGE.margin + indent, y)
      y += lineHeight
    }
  }

  const titleFont = sheet.boldTitle ? `700 ${TITLE_FONT}` : TITLE_FONT
  write([sheet.title], titleFont, 54)
  ctx.fillRect(PAGE.margin, y - 6, ctx.measureText(sheet.title).width, 4)
  y += 40

  for (const item of sheet.items) {
    const name = wrap(item.name, TEXT_FONT, INDENT)
    const note = item.note ? wrap(item.note, NOTE_FONT, INDENT) : []
    if (y + name.length * 48 + note.length * 42 + 6 > PAGE.height - PAGE.margin) ctx = newPage()
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(PAGE.margin + CIRCLE_RADIUS + 2, y + 19, CIRCLE_RADIUS, 0, Math.PI * 2)
    ctx.stroke()
    write(name, TEXT_FONT, 48, INDENT)
    write(note, NOTE_FONT, 42, INDENT)
    y += 6
  }

  if (sheet.footer.length > 0) {
    const footer = sheet.footer.flatMap((line) => wrap(line, TEXT_FONT))
    if (y + 30 + footer.length * 48 > PAGE.height - PAGE.margin) ctx = newPage()
    else y += 30
    write(footer, TEXT_FONT, 48)
  }
  return pages
}
