import { fileURLToPath } from 'node:url'
import { loadNuxtConfig } from '@nuxt/kit'
import { describe, expect, it } from 'vitest'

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
    ]

    for (const route of expectedRoutes)
      expect(routeRules[route]).toMatchObject({ prerender: true, ssr: false })

    expect(config.nitro?.prerender?.routes).toEqual(expect.arrayContaining(expectedRoutes))
  })

  it('prerenders authentication entry points with client modules for EdgeOne', async () => {
    const config = await loadNuxtConfig({ cwd: rootDir })
    const routeRules = config.routeRules ?? {}
    const expectedRoutes = ['/signup', '/link', '/auth/sso', '/auth/github', '/auth/callback', '/auth/cook-account']

    for (const route of expectedRoutes)
      expect(routeRules[route]).toMatchObject({ prerender: true, ssr: false })

    expect(routeRules['/auth/**']).toMatchObject({ ssr: false })
    expect(routeRules['/auth/sso']).toMatchObject({
      prerender: true,
      ssr: false,
      headers: {
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
        'x-robots-tag': 'noindex, nofollow, noarchive',
      },
    })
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
})
