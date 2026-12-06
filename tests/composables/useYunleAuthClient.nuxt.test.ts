// @vitest-environment nuxt
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useNuxtApp } from '#imports'
import { useYunleAuthClient } from '../../app/composables/useYunleAuthClient'

function createDeferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

describe('useYunleAuthClient refresh epoch guard', () => {
  const originalFetch = globalThis.$fetch

  beforeEach(() => {
    const nuxtApp = useNuxtApp()
    nuxtApp._yunleOidcSession = null
    nuxtApp._yunleOidcRefreshInflight = null
    nuxtApp._serverSessionEpoch = 0
    nuxtApp._serverSessionLastSealedAccessToken = undefined
  })

  afterEach(() => {
    vi.stubGlobal('$fetch', originalFetch)
  })

  it('ignores stale bootstrap responses when logout increments _serverSessionEpoch mid-flight', async () => {
    const deferred = createDeferred<{ accessToken: string, expiresAt: number }>()
    vi.stubGlobal('$fetch', vi.fn(() => deferred.promise))

    const nuxtApp = useNuxtApp()
    const client = useYunleAuthClient()
    client.setSession({
      accessToken: 'expiring-token',
      refreshToken: '',
      expiresAt: Date.now() + 5_000,
      userId: 'uid-1',
    })

    const pending = client.getSession()

    // Simulate logout happening before /api/session/bootstrap resolves
    nuxtApp._serverSessionEpoch = 1
    client.clearSession()

    deferred.resolve({
      accessToken: 'fresh-token-from-stale-request',
      expiresAt: Date.now() + 3600_000,
    })

    const result = await pending
    expect(result.data.session).toBeNull()
    expect(nuxtApp._yunleOidcSession).toBeNull()
    expect(nuxtApp._serverSessionLastSealedAccessToken).toBeUndefined()
  })
})
