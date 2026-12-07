import { getQuery, sendRedirect } from 'h3'

const SAFE_SLUG_PATTERN = /^[\w.-]+$/

export default defineEventHandler((event) => {
  const rawSlug = getRouterParam(event, 'slug') ?? ''
  let slug = rawSlug
  try {
    slug = decodeURIComponent(rawSlug)
  }
  catch {
    return sendRedirect(event, '/explore', 301)
  }

  if (!slug || slug === '.' || slug === '..' || !SAFE_SLUG_PATTERN.test(slug))
    return sendRedirect(event, '/explore', 301)

  const query = getQuery(event)
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        if (typeof item === 'string')
          search.append(key, item)
      }
    }
    else if (typeof value === 'string') {
      search.set(key, value)
    }
  }
  const suffix = search.toString() ? `?${search.toString()}` : ''
  return sendRedirect(event, `/apps/${encodeURIComponent(slug)}${suffix}`, 301)
})
