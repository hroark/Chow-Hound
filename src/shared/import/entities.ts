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

export function stripTags(html: string): string {
  // Decode first so encoded tags cannot reappear after stripping.
  let text = decodeEntities(html)
  let previous = ''
  while (text !== previous) {
    previous = text
    text = text.replace(/<!--[\s\S]*?-->/g, '')
    text = text.replace(/<\/?[a-zA-Z][^<>]*>/g, '')
  }
  text = text.replace(/<\/?[a-zA-Z][^<>]*$/g, '')
  return text.replace(/\u00a0/g, ' ').trim()
}
