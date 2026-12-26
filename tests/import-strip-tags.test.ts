import { describe, expect, it } from 'vitest'
import { stripTags } from '../src/shared/import/entities.ts'

describe('import HTML sanitizing', () => {
  it('decodes entities before stripping tags so encoded markup cannot come back', () => {
    expect(stripTags('&lt;script&gt;alert(1)&lt;/script&gt;Safe')).toBe('alert(1)Safe')
  })

  it('strips nested and incomplete tags instead of leaving a reconstructed script tag', () => {
    expect(stripTags('<scr<script>ipt>alert(1)</script>')).toBe('alert(1)')
    expect(stripTags('Hello <script')).toBe('Hello')
  })

  it('keeps ordinary recipe text, including a lone less-than sign', () => {
    expect(stripTags('Use salt &lt; 1 tsp')).toBe('Use salt < 1 tsp')
    expect(stripTags('1/2 tsp')).toBe('1/2 tsp')
  })
})
