import { describe, expect, it } from 'vitest'
import { youTubeEmbedUrl } from '@/lib/youtube'

describe('youTubeEmbedUrl', () => {
  it.each([
    'https://www.youtube.com/watch?v=zSWdZVtXT7E',
    'https://www.youtube.com/watch?t=3&v=zSWdZVtXT7E',
    'https://youtu.be/zSWdZVtXT7E',
    'https://www.youtube.com/shorts/zSWdZVtXT7E',
    'https://www.youtube.com/embed/zSWdZVtXT7E?rel=0',
  ])('embeds %s', (url) => expect(youTubeEmbedUrl(url)).toBe('https://www.youtube.com/embed/zSWdZVtXT7E'))

  it.each([undefined, '', 'javascript:alert(1)', 'https://evil.example/youtube.com/embed/zSWdZVtXT7E'])(
    'rejects %j',
    (url) => expect(youTubeEmbedUrl(url)).toBeNull()
  )
})
