/** Returns the path only when it stays on this site, so a crafted link cannot send a user elsewhere. */
export function safeRedirectPath(raw: string | null): string | null {
  if (!raw || !raw.startsWith('/')) return null
  const base = 'http://same-site.invalid'
  try {
    const url = new URL(raw, base)
    return url.origin === base ? url.pathname + url.search + url.hash : null
  } catch {
    return null
  }
}
