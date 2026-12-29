import { describe, expect, it } from 'vitest'
import { CURATED_PRODUCT_SLUGS } from '../../shared/config/products'
import { extractRawSearch, resolveLegacyAppRedirect } from '../../shared/utils/app-routing'

describe('single-track /apps canonical routing matrix', () => {
  it('keeps all curated flagship slugs canonical on /apps/:slug and redirects legacy prefixes in one hop', () => {
    for (const slug of CURATED_PRODUCT_SLUGS) {
      expect(resolveLegacyAppRedirect(`/apps/${slug}`)).toBeNull()
      expect(resolveLegacyAppRedirect(`/apps/${slug}/changelog`)).toBeNull()
      expect(resolveLegacyAppRedirect(`/app/${slug}`)).toEqual({ to: `/apps/${slug}`, statusCode: 301 })
      expect(resolveLegacyAppRedirect(`/products/${slug}`)).toEqual({ to: `/apps/${slug}`, statusCode: 301 })
      expect(resolveLegacyAppRedirect(`/products/${slug}/changelog`)).toEqual({ to: `/apps/${slug}/changelog`, statusCode: 301 })
    }
  })

  it('redirects /explore, /products, /app, aliases, casing, and management paths idempotently', () => {
    const cases: Array<[string, { to: string, statusCode: 301 | 302 }]> = [
      ['/explore', { to: '/apps', statusCode: 301 }],
      ['/explore/', { to: '/apps', statusCode: 301 }],
      ['/products', { to: '/apps', statusCode: 301 }],
      ['/products/', { to: '/apps', statusCode: 301 }],
      ['/app', { to: '/apps', statusCode: 301 }],
      ['/products/play', { to: '/apps/play', statusCode: 301 }],
      ['/products/download', { to: '/download', statusCode: 301 }],
      ['/products/new', { to: '/profile/apps/new', statusCode: 302 }],
      ['/products/comments', { to: '/apps/yunyan', statusCode: 301 }],
      ['/products/merch', { to: '/apps/yunmerch', statusCode: 301 }],
      ['/products/merch/changelog', { to: '/apps/yunmerch/changelog', statusCode: 301 }],
      ['/products/bad$slug', { to: '/apps', statusCode: 301 }],
      ['/app/merch', { to: '/apps/yunmerch', statusCode: 301 }],
      ['/apps/merch', { to: '/apps/yunmerch', statusCode: 301 }],
      ['/apps/merch/changelog', { to: '/apps/yunmerch/changelog', statusCode: 301 }],
      ['/app/comments', { to: '/apps/yunyan', statusCode: 301 }],
      ['/apps/comments', { to: '/apps/yunyan', statusCode: 301 }],
      ['/apps/comments/changelog', { to: '/apps/yunyan/changelog', statusCode: 301 }],
      ['/apps/TODO', { to: '/apps/todo', statusCode: 301 }],
      ['/apps/TODO/changelog', { to: '/apps/todo/changelog', statusCode: 301 }],
      ['/app/download', { to: '/download', statusCode: 301 }],
      ['/apps/download', { to: '/download', statusCode: 301 }],
      ['/app/new', { to: '/profile/apps/new', statusCode: 302 }],
      ['/apps/new', { to: '/profile/apps/new', statusCode: 302 }],
      ['/apps/todo/edit', { to: '/profile/apps/todo/edit', statusCode: 302 }],
      ['/apps/demo/edit', { to: '/profile/apps/demo/edit', statusCode: 302 }],
    ]

    for (const [input, expected] of cases) {
      expect(resolveLegacyAppRedirect(input)).toEqual(expected)
      expect(resolveLegacyAppRedirect(expected.to)).toBeNull()
    }
  })

  it('leaves /apps, cloud apps, and author-scoped apps untouched', () => {
    expect(resolveLegacyAppRedirect('/apps')).toBeNull()
    expect(resolveLegacyAppRedirect('/apps/play')).toBeNull()
    expect(resolveLegacyAppRedirect('/apps/play/changelog')).toBeNull()
    expect(resolveLegacyAppRedirect('/u/alice/apps/todo')).toBeNull()
    expect(resolveLegacyAppRedirect('/u/alice/apps/todo/edit')).toBeNull()
  })

  it('extracts raw search strings verbatim without re-encoding', () => {
    expect(extractRawSearch('/explore?q=%20&tag=a&empty=&tag=b#top')).toBe('?q=%20&tag=a&empty=&tag=b')
    expect(extractRawSearch('/apps/todo#downloads')).toBe('')
    expect(extractRawSearch('/apps/todo')).toBe('')
  })
})
