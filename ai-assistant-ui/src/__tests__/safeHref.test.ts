import { describe, expect, it } from 'vitest'
import { safeHref } from '@/lib/safeHref'

describe('safeHref', () => {
  it.each(['https://example.com/a', 'http://example.com', '/booking?movie=1', './x', '../x', '#top', '?q=1', 'docs/readme'])(
    'allows %s',
    (href) => expect(safeHref(href)).toBe(href)
  )

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    ' javascript:alert(1)',
    'java\nscript:alert(1)',
    'java\tscript:alert(1)',
    '\u0001javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'mailto:a@example.com',
    '//evil.example/path',
    '/\\evil.example',
    '',
  ])('rejects %j', (href) => expect(safeHref(href)).toBeNull())
})
