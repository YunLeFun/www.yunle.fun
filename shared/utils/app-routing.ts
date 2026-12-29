import { isCuratedProductSlug, resolveCanonicalProductSlug } from '../config/products'

const SAFE_SLUG_PATTERN = /^[\w.-]+$/

export const MY_APPS_PATH = '/profile/apps'
export const MY_APPS_NEW_PATH = '/profile/apps/new'

export interface RouteRedirectDecision {
  to: string
  statusCode: 301 | 302
}

export function getMyAppEditPath(slug: string): string {
  return `${MY_APPS_PATH}/${encodeURIComponent(slug)}/edit`
}

function safeDecodeSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment)
  }
  catch {
    return null
  }
}

function isSafeSlug(slug: string | null): slug is string {
  return Boolean(slug && slug !== '.' && slug !== '..' && SAFE_SLUG_PATTERN.test(slug))
}

function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/')
    return '/'
  const withoutTrailing = pathname.replace(/\/+$/, '')
  return withoutTrailing || '/'
}

/**
 * 从原始请求 URL 中截取 verbatim 查询串（含前导 `?`），不做重新解析或重编码。
 */
export function extractRawSearch(rawUrl: string): string {
  const hashIndex = rawUrl.indexOf('#')
  const withoutHash = hashIndex >= 0 ? rawUrl.slice(0, hashIndex) : rawUrl
  const queryIndex = withoutHash.indexOf('?')
  return queryIndex >= 0 ? withoutHash.slice(queryIndex) : ''
}

function resolveCanonicalAppSegment(slug: string): string {
  return resolveCanonicalProductSlug(slug) ?? encodeURIComponent(slug)
}

/**
 * 单轨 `/apps` 规范路径跳转解析器（SSR、Nitro middleware 与客户端 SPA 共用）。
 *
 * 严格满足：
 * 1. 幂等性：resolveLegacyAppRedirect(decision.to) === null；
 * 2. 单跳：`/explore`、`/products/*`、`/app/*`、别名与大小写一步直达最终 `/apps/*` 或后台地址；
 * 3. 安全边界：绝不吞掉 `/u/:owner/apps/:slug` 或作者编辑路由。
 */
export function resolveLegacyAppRedirect(rawPathname: string): RouteRedirectDecision | null {
  const pathname = normalizePathname(rawPathname)
  if (pathname === '/')
    return null

  const lowerPath = pathname.toLowerCase()
  if (lowerPath === '/explore' || lowerPath === '/products' || lowerPath === '/app')
    return { to: '/apps', statusCode: 301 }

  const segments = pathname.split('/').filter(Boolean)
  const head = segments[0]?.toLowerCase()

  if (head === 'products') {
    if (segments.length === 2) {
      const slug = safeDecodeSegment(segments[1]!)
      if (!isSafeSlug(slug))
        return { to: '/apps', statusCode: 301 }

      const lowerSlug = slug.toLowerCase()
      if (lowerSlug === 'download')
        return { to: '/download', statusCode: 301 }
      if (lowerSlug === 'new')
        return { to: MY_APPS_NEW_PATH, statusCode: 302 }

      return { to: `/apps/${resolveCanonicalAppSegment(slug)}`, statusCode: 301 }
    }

    if (segments.length === 3 && segments[2]?.toLowerCase() === 'changelog') {
      const slug = safeDecodeSegment(segments[1]!)
      if (!isSafeSlug(slug))
        return { to: '/apps', statusCode: 301 }
      return { to: `/apps/${resolveCanonicalAppSegment(slug)}/changelog`, statusCode: 301 }
    }

    return null
  }

  if (head === 'app' && segments.length === 2) {
    const slug = safeDecodeSegment(segments[1]!)
    if (!isSafeSlug(slug))
      return { to: '/apps', statusCode: 301 }

    const lowerSlug = slug.toLowerCase()
    if (lowerSlug === 'download')
      return { to: '/download', statusCode: 301 }
    if (lowerSlug === 'new')
      return { to: MY_APPS_NEW_PATH, statusCode: 302 }

    return { to: `/apps/${resolveCanonicalAppSegment(slug)}`, statusCode: 301 }
  }

  if (head === 'apps') {
    if (segments.length === 2) {
      const slug = safeDecodeSegment(segments[1]!)
      if (!isSafeSlug(slug))
        return null

      const lowerSlug = slug.toLowerCase()
      if (lowerSlug === 'download')
        return { to: '/download', statusCode: 301 }
      if (lowerSlug === 'new')
        return { to: MY_APPS_NEW_PATH, statusCode: 302 }

      const canonicalProduct = resolveCanonicalProductSlug(slug)
      if (canonicalProduct && (!isCuratedProductSlug(slug) || slug !== canonicalProduct))
        return { to: `/apps/${canonicalProduct}`, statusCode: 301 }

      return null
    }

    if (segments.length === 3) {
      const slug = safeDecodeSegment(segments[1]!)
      const action = segments[2]?.toLowerCase()
      if (!isSafeSlug(slug))
        return null

      if (action === 'edit')
        return { to: getMyAppEditPath(slug), statusCode: 302 }

      if (action === 'changelog') {
        const canonicalProduct = resolveCanonicalProductSlug(slug)
        if (canonicalProduct && (!isCuratedProductSlug(slug) || slug !== canonicalProduct))
          return { to: `/apps/${canonicalProduct}/changelog`, statusCode: 301 }
      }
    }
  }

  return null
}
