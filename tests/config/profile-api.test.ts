import { fileURLToPath } from 'node:url'
import { loadNuxtConfig } from '@nuxt/kit'
import { afterEach, describe, expect, it, vi } from 'vitest'

const rootDir = fileURLToPath(new URL('../..', import.meta.url))

describe('public profile API configuration', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('defaults to api.yunle.fun financeOrigin and omits retired CloudBase config keys', async () => {
    vi.stubEnv('NUXT_PUBLIC_FINANCE_ORIGIN', '')
    const config = await loadNuxtConfig({ cwd: rootDir })

    expect(config.runtimeConfig?.public?.financeOrigin).toBe('https://api.yunle.fun')
    expect(config.runtimeConfig?.publicProfileBackend).toBeUndefined()
    expect(config.runtimeConfig?.public?.publicProfileBackend).toBeUndefined()
    expect(config.runtimeConfig?.accountApiHttpUrl).toBeUndefined()
    expect(config.runtimeConfig?.public?.cloudbaseRegion).toBeUndefined()
    expect(config.runtimeConfig?.public?.cloudbaseAccessKey).toBeUndefined()
    expect(config.runtimeConfig?.public?.cookieSessionMemory).toBeUndefined()
  })
})
