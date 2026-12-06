import { fileURLToPath } from 'node:url'
import { loadNuxtConfig } from '@nuxt/kit'
import { afterEach, describe, expect, it, vi } from 'vitest'

const rootDir = fileURLToPath(new URL('../..', import.meta.url))

describe('public profile API configuration', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('defaults to guangzhou public profiles and omits legacy /account-api HTTP fallback', async () => {
    vi.stubEnv('NUXT_PUBLIC_PROFILE_BACKEND', '')
    vi.stubEnv('NUXT_ACCOUNT_API_HTTP_URL', '')
    const config = await loadNuxtConfig({ cwd: rootDir })

    expect(config.runtimeConfig?.publicProfileBackend).toBe('guangzhou')
    expect(config.runtimeConfig?.public?.publicProfileBackend).toBe('guangzhou')
    expect(config.runtimeConfig?.accountApiHttpUrl).toBe('')
  })
})
