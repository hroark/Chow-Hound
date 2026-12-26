const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
}

export function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (full, body: string) => {
    if (body[0] === '#') {
      const hex = body[1] === 'x' || body[1] === 'X'
      const code = Number.parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10)
      if (!Number.isFinite(code)) return full
      try {
        return String.fromCodePoint(code)
      } catch {
        return full
      }
    }
    return NAMED[body] ?? full
  })
}

function decodeRepeatedly(value: string): string {
  let text = value
  let previous = ''
  while (text !== previous) {
    previous = text
    text = decodeEntities(text)
  }
  return text
}

function isTagStart(html: string, index: number): boolean {
  const next = html[index + 1]
  if (!next) return false
  if (next === '/' || next === '!' || next === '?') return true
  return /[A-Za-z]/.test(next)
}

function stripMarkupOnce(html: string): string {
  let out = ''
  let i = 0
  while (i < html.length) {
    if (html[i] !== '<' || !isTagStart(html, i)) {
      out += html[i]
      i += 1
      continue
    }

    if (html.startsWith('<!--', i)) {
      const end = html.indexOf('-->', i + 4)
      i = end === -1 ? html.length : end + 3
      continue
    }

    i += 1
    while (i < html.length) {
      if (html[i] === '<') break
      if (html[i] === '>') {
        i += 1
        break
      }
      i += 1
    }
  }
  return out
}

export function stripTags(html: string): string {
  // Decode first so encoded tags cannot reappear after stripping.
  let text = decodeRepeatedly(html)
  let previous = ''
  while (text !== previous) {
    previous = text
    text = stripMarkupOnce(text)
  }
  return text.replace(/\u00a0/g, ' ').trim()
}
