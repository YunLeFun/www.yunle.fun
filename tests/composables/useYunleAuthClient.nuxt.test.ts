// @vitest-environment nuxt
import { registerEndpoint } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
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
  const bootstrap = vi.fn()
  registerEndpoint('/api/session/bootstrap', { method: 'POST', handler: () => bootstrap() })

  beforeEach(() => {
    bootstrap.mockReset()
    const nuxtApp = useNuxtApp()
    nuxtApp._yunleOidcSession = null
    nuxtApp._yunleOidcRefreshInflight = null
    nuxtApp._serverSessionEpoch = 0
    nuxtApp._serverSessionLastSealedAccessToken = undefined
  })

  it('ignores stale bootstrap responses when logout increments _serverSessionEpoch mid-flight', async () => {
    const deferred = createDeferred<{ accessToken: string, expiresAt: number }>()
    bootstrap.mockReturnValueOnce(deferred.promise)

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
    expect(bootstrap).toHaveBeenCalledOnce()
    expect(result.data.session).toBeNull()
    expect(nuxtApp._yunleOidcSession).toBeNull()
    expect(nuxtApp._serverSessionLastSealedAccessToken).toBeUndefined()
  })

  it('never assigns another cookie owner’s token to the old identity', async () => {
    bootstrap.mockResolvedValue({
      accessToken: 'other',
      expiresAt: Date.now() + 3600_000,
      user: { uid: 'uid-2' },
    })
    const client = useYunleAuthClient()
    client.setSession({ accessToken: 'expiring', userId: 'uid-1', expiresAt: Date.now() + 100 })
    expect((await client.getSession()).data.session).toBeNull()
    expect(bootstrap).toHaveBeenCalledOnce()
    expect(useNuxtApp()._yunleOidcSession).toBeNull()
    expect(await client.refreshSession('uid-1')).toBeNull()
  })

  it('does not revive a replaced or cleared session on a late refresh', async () => {
    const old = createDeferred<unknown>()
    bootstrap.mockReturnValueOnce(old.promise)
    const client = useYunleAuthClient()
    client.setSession({ accessToken: 'first', userId: 'uid-1', expiresAt: Date.now() + 100 })
    const pending = client.getSession()
    client.clearSession()
    client.setSession({ accessToken: 'second', userId: 'uid-2' })
    old.resolve({ accessToken: 'stale', user: { uid: 'uid-1' } })
    expect((await pending).data.session).toBeNull()
    expect((await client.getSession()).data.session?.access_token).toBe('second')
  })
})
