import { fileURLToPath } from 'node:url'
import { loadNuxtConfig } from '@nuxt/kit'
import { describe, expect, it } from 'vitest'
import { CURATED_APP_LANDING_SLUGS } from '../../app/config/app-landings'

const rootDir = fileURLToPath(new URL('../..', import.meta.url))

describe('edgeOne client route rendering', () => {
  it('prerenders fixed client-only account routes for EdgeOne', async () => {
    const config = await loadNuxtConfig({ cwd: rootDir })
    const routeRules = config.routeRules ?? {}
    const expectedRoutes = [
      '/profile',
      '/clouds',
      '/settings',
      '/account-status',
      '/feed',
      '/apps',
      '/apps/new',
      '/home',
      '/recent',
      '/workshops',
      '/accounts',
      '/reports',
    ]

    for (const route of expectedRoutes)
      expect(routeRules[route]).toMatchObject({ prerender: true, ssr: false })

    expect(config.nitro?.prerender?.routes).toEqual(expect.arrayContaining(expectedRoutes))
  })

  it('prerenders authentication entry points with client modules for EdgeOne', async () => {
    const config = await loadNuxtConfig({ cwd: rootDir })
    const routeRules = config.routeRules ?? {}
    const expectedRoutes = ['/signup', '/link', '/auth/github', '/auth/callback']

    for (const route of expectedRoutes)
      expect(routeRules[route]).toMatchObject({ prerender: true, ssr: false })

    expect(routeRules['/auth/**']).toMatchObject({ ssr: false })
    expect(routeRules['/auth/callback']).toMatchObject({
      prerender: true,
      ssr: false,
      headers: {
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
        'x-robots-tag': 'noindex, nofollow, noarchive',
      },
    })
    expect(config.nitro?.prerender?.routes).toEqual(expect.arrayContaining(expectedRoutes))
  })

  it('serves the login form as prerendered HTML', async () => {
    const config = await loadNuxtConfig({ cwd: rootDir })

    expect(config.ssr).toBe(true)
    expect(config.routeRules?.['/login']?.prerender).toBe(true)
    expect(config.routeRules?.['/login']?.ssr).not.toBe(false)
    expect(config.nitro?.prerender?.routes).toContain('/login')
  })

  it('serves the wallet shell as prerendered HTML', async () => {
    const config = await loadNuxtConfig({ cwd: rootDir })

    expect(config.ssr).toBe(true)
    expect(config.routeRules?.['/wallet']?.prerender).toBe(true)
    expect(config.routeRules?.['/wallet']?.ssr).not.toBe(false)
    expect(config.nitro?.prerender?.routes).toContain('/wallet')
  })

  it('prerenders the fixed reward claim shell without exposing it to caches or crawlers', async () => {
    const config = await loadNuxtConfig({ cwd: rootDir })

    expect(config.routeRules?.['/claim']).toMatchObject({
      prerender: true,
      ssr: false,
      headers: {
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
        'x-robots-tag': 'noindex, nofollow, noarchive',
      },
    })
    expect(config.nitro?.prerender?.routes).toContain('/claim')
  })

  it('serves curated app landing routes and /apps/** via SSR with private no-store cache headers', async () => {
    const config = await loadNuxtConfig({ cwd: rootDir })
    const routeRules = config.routeRules ?? {}

    expect(routeRules['/apps/**']).toMatchObject({
      ssr: true,
      headers: {
        'cache-control': 'private, no-store',
      },
    })

    expect(CURATED_APP_LANDING_SLUGS).toEqual(expect.arrayContaining(['todo', 'saier', 'yunmerch', 'cook', 'life']))
    expect(routeRules['/apps/merch']).toEqual({ redirect: { to: '/apps/yunmerch', statusCode: 301 } })
    for (const slug of CURATED_APP_LANDING_SLUGS) {
      expect(routeRules[`/apps/${slug}`]).toMatchObject({
        ssr: true,
        headers: {
          'cache-control': 'private, no-store',
        },
      })
    }
  })
})
