import { describe, expect, it } from 'vitest'
import { safeRedirectPath } from '@/lib/safeRedirect'

describe('safeRedirectPath', () => {
  it('keeps same-site paths', () => {
    expect(safeRedirectPath('/booking?cinema=a#top')).toBe('/booking?cinema=a#top')
  })
  it.each([null, '', 'https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example', 'javascript:alert(1)'])(
    'rejects %j',
    (raw) => expect(safeRedirectPath(raw)).toBeNull()
  )
})
