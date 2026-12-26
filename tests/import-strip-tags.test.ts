import { describe, expect, it } from 'vitest'
import { stripTags } from '../src/shared/import/entities.ts'

describe('import HTML sanitizing', () => {
  it('decodes entities before stripping tags so encoded markup cannot come back', () => {
    expect(stripTags('&lt;script&gt;alert(1)&lt;/script&gt;Safe')).toBe('alert(1)Safe')
    expect(stripTags('&amp;lt;script&amp;gt;alert(1)&amp;lt;/script&amp;gt;')).toBe('alert(1)')
  })

  it('strips nested and incomplete tags instead of leaving a reconstructed script tag', () => {
    const nested = stripTags('<scr<script>ipt>alert(1)</script>')
    expect(nested.toLowerCase()).not.toContain('<script')
    expect(nested).toContain('alert(1)')
    expect(stripTags('Hello <script')).toBe('Hello')
    expect(stripTags('Hello <SCRIPT SRC=x>alert(1)</SCRIPT>')).toBe('Hello alert(1)')
  })

  it('strips HTML comments, including nested or incomplete comment markers', () => {
    expect(stripTags('Keep<!-- secret --> this')).toBe('Keep this')
    const nested = stripTags('Keep<!<!-- -->-- still --> this')
    expect(nested.toLowerCase()).not.toContain('<!--')
    expect(nested.startsWith('Keep')).toBe(true)
    expect(stripTags('Keep<!-- unclosed')).toBe('Keep')
  })

  it('keeps ordinary recipe text, including a lone less-than sign', () => {
    expect(stripTags('Use salt &lt; 1 tsp')).toBe('Use salt < 1 tsp')
    expect(stripTags('1/2 tsp')).toBe('1/2 tsp')
  })
})
