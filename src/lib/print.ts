import { formatChicagoDate } from '../shared/chicago.ts'
import type { ChosenMeal } from './round.ts'

export const LIST_TITLE = 'What we’re making'

// US Letter at 200 dots per inch.
const PAGE = { width: 1700, height: 2200, margin: 130 }
const TITLE_FONT = '600 68px Georgia, serif'
const NAME_FONT = '600 42px Georgia, serif'
const TEXT_FONT = '38px Georgia, serif'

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

export async function shareMealList(meals: ChosenMeal[], sharedAt: string | null): Promise<void> {
  const pages = drawPages(meals, sharedAt)
  const files = await Promise.all(pages.map(async (canvas, index) => {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('Could not prepare the list for printing.')
    return new File([blob], `meal-list-${index + 1}.png`, { type: 'image/png' })
  }))
  if (!navigator.canShare({ files })) throw new Error('This device cannot print from the app. Open Chow Hound in Safari to print.')
  try {
    await navigator.share({ files })
  } catch (err) {
    // Closing the share sheet without printing is not a problem to report.
    if (!(err instanceof Error && err.name === 'AbortError')) throw err
  }
}

function drawPages(meals: ChosenMeal[], sharedAt: string | null): HTMLCanvasElement[] {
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
  const wrap = (text: string, font: string) => {
    ctx.font = font
    return wrapText(text, (line) => ctx.measureText(line).width <= width)
  }
  const write = (lines: string[], font: string, lineHeight: number) => {
    ctx.font = font
    for (const line of lines) {
      ctx.fillText(line, PAGE.margin, y)
      y += lineHeight
    }
  }

  write([LIST_TITLE], TITLE_FONT, 90)
  if (sharedAt) write([`Chosen ${formatChicagoDate(sharedAt)}`], TEXT_FONT, 54)
  y += 40

  for (const meal of meals) {
    const name = wrap(meal.name, NAME_FONT)
    const note = meal.note ? wrap(meal.note, TEXT_FONT) : []
    const height = name.length * 56 + note.length * 50 + 50
    if (y + height > PAGE.height - PAGE.margin) ctx = newPage()
    write(name, NAME_FONT, 56)
    write(note, TEXT_FONT, 50)
    ctx.fillRect(PAGE.margin, y + 14, width, 2)
    y += 50
  }
  return pages
}
