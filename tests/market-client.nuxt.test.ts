// @vitest-environment nuxt
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useMarket } from '../app/composables/useMarket'

const { session, send } = vi.hoisted(() => ({ session: vi.fn(), send: vi.fn() }))
mockNuxtImport('useRequestFetch', () => () => send)
mockNuxtImport('useYunleAuthClient', () => () => ({ getSession: session }))

afterEach(() => {
  session.mockReset()
  send.mockReset()
})

describe('official site market requests', () => {
  it('posts directly to the main API using the revision the owner edited', async () => {
    session.mockResolvedValue({ data: { session: { access_token: 'fixture' } } })
    await useMarket()('apps/demo/submissions', { body: { name: 'Demo' }, version: 'rev1' })
    expect(send).toHaveBeenCalledWith('https://api.yunle.fun/v1/apps/demo/submissions', expect.objectContaining({
      headers: { 'Authorization': 'Bearer fixture', 'If-Match': '"rev1"' },
      method: 'POST',
      retry: 0,
    }))
  })

  it('never submits private data after session expiry', async () => {
    session.mockResolvedValue({ data: { session: null } })
    await expect(useMarket()('workshops', { body: { name: 'Demo' } })).rejects.toThrow('登录已过期')
    expect(send).not.toHaveBeenCalled()
  })

  it('loads public charts without credentials', async () => {
    await useMarket()('catalog/discovery', { anonymous: true })
    expect(session).not.toHaveBeenCalled()
    expect(send).toHaveBeenCalledWith('https://api.yunle.fun/v1/catalog/discovery', expect.objectContaining({ method: 'GET', headers: {} }))
  })
})
