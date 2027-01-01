import { llmopsService, type Movie } from '@/services'

export interface MovieMatch {
  movie: Movie
  reason: string
}

/** Asks the language model for the best match. Null when its answer names no movie of the catalog. */
export async function findMovieWithAi(query: string, movies: Movie[], signal: AbortSignal): Promise<MovieMatch | null> {
  const catalog = movies.map((m) => `${m.title} (Genre: ${m.genre}, Rating: ${m.rating}, Story: ${m.synopsis})`).join(' | ')
  const prompt = `User preference: "${query}". Current movies: ${catalog}.
Return strictly:
MATCH: <Exact Movie Title>
REASON: <1 sentence why it matches>`

  const { response = '' } = await llmopsService.sendChatMessage(prompt, 'groq', signal)
  const field = (name: string) =>
    response
      .split('\n')
      .find((l) => l.startsWith(`${name}:`))
      ?.slice(name.length + 1)
      .trim()

  const title = field('MATCH')?.toLowerCase()
  const movie = movies.find(
    (m) => (title && m.title.toLowerCase().includes(title)) || response.toLowerCase().includes(m.title.toLowerCase())
  )
  return movie ? { movie, reason: field('REASON') || `AI selected ${movie.title} for your preference.` } : null
}

/** Word match over title, genre and synopsis, used when the model is slow or unavailable. */
export function findMovieByKeywords(query: string, movies: Movie[]): MovieMatch | null {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 2)
  const movie = movies.find((m) => {
    const text = `${m.title} ${m.genre ?? ''} ${m.synopsis ?? ''}`.toLowerCase()
    return words.some((w) => text.includes(w))
  })
  return movie ? { movie, reason: `Matched "${query}" with the title, genre or story of ${movie.title}.` } : null
}
