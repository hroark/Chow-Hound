import { formatChicagoDate } from '../shared/chicago.ts'
import { combineIngredients } from '../shared/ingredients.ts'
import type { ChosenMeal } from './round.ts'

export type PrintSheet = {
  title: string
  /** Lines under the title. */
  intro: string[]
  items: { name: string; note: string | null }[]
  /** Lines under the list. */
  footer: string[]
  /** The ingredient page: an underlined heading and open-circle bullets, close together. */
  bulleted: boolean
  fileName: string
}

export type MealIngredients = { id: string; ingredients: string | null }

export function mealSheet(meals: ChosenMeal[], sharedAt: string | null): PrintSheet {
  return {
    title: 'What we’re making',
    intro: sharedAt ? [`Chosen ${formatChicagoDate(sharedAt)}`] : [],
    items: meals.map(({ name, note }) => ({ name, note })),
    footer: [],
    bulleted: false,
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
    intro: [],
    items: combineIngredients(listed.map((meal) => meal.ingredients)).map((name) => ({ name, note: null })),
    footer: missing.length > 0 ? [`No ingredients saved for ${missing.map((meal) => meal.name).join('; ')}`] : [],
    bulleted: true,
    fileName: 'ingredients',
  }
}

// US Letter at 200 dots per inch.
const PAGE = { width: 1700, height: 2200, margin: 130 }
const TITLE_FONT = '600 68px Georgia, serif'
const NAME_FONT = '600 42px Georgia, serif'
const TEXT_FONT = '38px Georgia, serif'
const BULLET_TITLE_FONT = '700 46px Calibri, Carlito, Helvetica, Arial, sans-serif'
const BULLET_FONT = '40px Calibri, Carlito, Helvetica, Arial, sans-serif'
const BULLET_INDENT = 60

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

export async function shareSheet(sheet: PrintSheet): Promise<void> {
  const pages = drawPages(sheet)
  const files = await Promise.all(pages.map(async (canvas, index) => {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('Could not prepare the list for printing.')
    return new File([blob], `${sheet.fileName}-${index + 1}.png`, { type: 'image/png' })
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

  if (sheet.bulleted) {
    write([sheet.title], BULLET_TITLE_FONT, 54)
    ctx.fillRect(PAGE.margin, y - 6, ctx.measureText(sheet.title).width, 4)
    y += 40
    for (const item of sheet.items) {
      const lines = wrap(item.name, BULLET_FONT, BULLET_INDENT)
      if (y + lines.length * 60 > PAGE.height - PAGE.margin) ctx = newPage()
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(PAGE.margin + 14, y + 20, 10, 0, Math.PI * 2)
      ctx.stroke()
      write(lines, BULLET_FONT, 60, BULLET_INDENT)
    }
    const footer = sheet.footer.flatMap((line) => wrap(line, BULLET_FONT))
    if (y + 40 + footer.length * 60 > PAGE.height - PAGE.margin) ctx = newPage()
    y += 40
    write(footer, BULLET_FONT, 60)
    return pages
  }

  write([sheet.title], TITLE_FONT, 90)
  for (const line of sheet.intro) write(wrap(line, TEXT_FONT), TEXT_FONT, 54)
  y += 40

  for (const item of sheet.items) {
    const name = wrap(item.name, NAME_FONT)
    const note = item.note ? wrap(item.note, TEXT_FONT) : []
    const height = name.length * 56 + note.length * 50 + 50
    if (y + height > PAGE.height - PAGE.margin) ctx = newPage()
    write(name, NAME_FONT, 56)
    write(note, TEXT_FONT, 50)
    ctx.fillRect(PAGE.margin, y + 14, width, 2)
    y += 50
  }
  return pages
}
