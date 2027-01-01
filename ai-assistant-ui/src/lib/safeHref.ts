const SCHEME = /^[a-z][a-z0-9+.-]*:/i
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/

/**
 * Returns the href when it is safe to render as a link, otherwise null.
 * Only http(s) URLs and same-site relative links are allowed. Browsers ignore
 * control characters inside a scheme, so any URL containing one is rejected.
 */
export function safeHref(raw: string): string | null {
  if (!raw || CONTROL_CHARACTERS.test(raw)) return null
  const href = raw.trim()
  if (!href || /^[\\/]{2}/.test(href)) return null
  if (SCHEME.test(href)) return /^https?:\/\//i.test(href) ? href : null
  return href
}
