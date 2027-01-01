const VIDEO_URL =
  /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})(?:[?&#/]|$)/

/** Embeddable player URL, or null when the link is not a YouTube video. Nothing else goes in an iframe. */
export function youTubeEmbedUrl(url: string | null | undefined): string | null {
  const id = url?.trim().match(VIDEO_URL)?.[1]
  return id ? `https://www.youtube.com/embed/${id}` : null
}
