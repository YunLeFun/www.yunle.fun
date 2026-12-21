import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { disableSessionResponseCaching } from '../../server/utils/session-security'

describe('disableSessionResponseCaching', () => {
  it('prevents session responses from entering browser or CDN caches', () => {
    const setHeader = vi.fn()
    const event = {
      node: {
        res: { setHeader },
      },
    }

    disableSessionResponseCaching(event as never)

    expect(setHeader).toHaveBeenCalledWith('cache-control', 'private, no-store')
    expect(setHeader).toHaveBeenCalledWith('pragma', 'no-cache')
  })

  it('uses the Nuxt runtime secret without a legacy session password or build-time override', () => {
    const nuxtConfig = readFileSync(new URL('../../nuxt.config.ts', import.meta.url), 'utf8')
    const envExample = readFileSync(new URL('../../.env.example', import.meta.url), 'utf8')
    expect(envExample).toMatch(/^NUXT_APP_SECRET=/m)
    expect(envExample).not.toContain('NUXT_SESSION_PASSWORD')
    expect(nuxtConfig).not.toContain('NUXT_SESSION_PASSWORD')
    expect(nuxtConfig).not.toContain('process.env.NUXT_APP_SECRET')
  })
})
