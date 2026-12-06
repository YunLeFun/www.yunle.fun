import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultDownloads } from '../../shared/public-content'

const h = vi.hoisted(() => ({
  fetch: vi.fn(),
  setResponseHeader: vi.fn(),
  setResponseStatus: vi.fn(),
}))

interface TestEvent {
  kind: string
  etag?: string
}

vi.stubGlobal('defineEventHandler', (handler: (event: TestEvent) => unknown) => handler)
vi.stubGlobal('getRouterParam', (event: TestEvent) => event.kind)
vi.stubGlobal('getHeader', (event: TestEvent, name: string) => name === 'if-none-match' ? event.etag : undefined)
vi.mock('#app/nuxt', () => ({ useRuntimeConfig: () => ({ publicContentApiUrl: 'https://content.example.test/' }) }))
vi.mock('#app/composables/ssr', () => ({ setResponseStatus: h.setResponseStatus }))
vi.stubGlobal('createError', (input: { statusCode: number, message: string }) =>
  Object.assign(new Error(input.message), input))
vi.stubGlobal('$fetch', h.fetch)
vi.stubGlobal('setResponseHeader', h.setResponseHeader)
vi.stubGlobal('setResponseStatus', h.setResponseStatus)

const { default: handler } = await import('../../server/api/public-content/[kind].get')

const published = {
  schemaVersion: 1,
  kind: 'announcements',
  releaseId: 'announcement-release',
  publishedAt: '2026-11-20T09:00:00.000Z',
  content: { items: [] },
}

describe('public content response caching', () => {
  beforeEach(() => {
    h.fetch.mockReset().mockResolvedValue(published)
    h.setResponseHeader.mockClear()
    h.setResponseStatus.mockClear()
  })

  it('allows a validated release to be cached briefly at the edge', async () => {
    const event = { kind: 'announcements' }

    await expect(handler(event as never)).resolves.toEqual(published)
    expect(h.setResponseHeader).toHaveBeenCalledWith(event, 'ETag', '"announcement-release"')
    expect(h.setResponseHeader).toHaveBeenLastCalledWith(event, 'Cache-Control', 'public, max-age=0, s-maxage=30, must-revalidate')
  })

  it('retains the validator and shared cache policy on a conditional hit', async () => {
    const event = { kind: 'announcements', etag: '"announcement-release"' }

    await expect(handler(event as never)).resolves.toBeNull()
    expect(h.setResponseStatus).toHaveBeenCalledWith(event, 304)
    expect(h.setResponseHeader).toHaveBeenCalledWith(event, 'ETag', '"announcement-release"')
    expect(h.setResponseHeader).toHaveBeenLastCalledWith(event, 'Cache-Control', 'public, max-age=0, s-maxage=30, must-revalidate')
  })

  it('returns an unpublished empty payload for announcements when upstream returns 404', async () => {
    h.fetch.mockRejectedValueOnce(Object.assign(new Error('not found'), { statusCode: 404 }))
    const event = { kind: 'announcements' }

    await expect(handler(event as never)).resolves.toEqual({
      schemaVersion: 1,
      kind: 'announcements',
      releaseId: 'unpublished',
      publishedAt: '1970-01-01T00:00:00.000Z',
      content: { items: [] },
    })
    expect(h.setResponseHeader).toHaveBeenCalledWith(event, 'ETag', '"unpublished"')
    expect(h.setResponseHeader).toHaveBeenLastCalledWith(event, 'Cache-Control', 'public, max-age=0, s-maxage=30, must-revalidate')

    h.fetch.mockRejectedValueOnce(Object.assign(new Error('not found'), { statusCode: 404 }))
    await expect(handler({ kind: 'announcements', etag: '"unpublished"' } as never)).resolves.toBeNull()
    expect(h.setResponseStatus).toHaveBeenCalledWith(expect.anything(), 304)
  })

  it('returns defaultDownloads when downloads upstream returns 404', async () => {
    h.fetch.mockRejectedValueOnce(Object.assign(new Error('not found'), { statusCode: 404 }))
    const event = { kind: 'downloads' }

    await expect(handler(event as never)).resolves.toEqual({
      schemaVersion: 1,
      kind: 'downloads',
      releaseId: 'unpublished',
      publishedAt: '1970-01-01T00:00:00.000Z',
      content: defaultDownloads,
    })
    expect(h.setResponseHeader).toHaveBeenCalledWith(event, 'ETag', '"unpublished"')
    expect(h.setResponseHeader).toHaveBeenLastCalledWith(event, 'Cache-Control', 'public, max-age=0, s-maxage=30, must-revalidate')
  })

  it('keeps non-404 upstream failures out of the shared cache', async () => {
    h.fetch.mockRejectedValueOnce(Object.assign(new Error('upstream unavailable'), { statusCode: 500 }))
    const event = { kind: 'announcements' }

    await expect(handler(event as never)).rejects.toMatchObject({ statusCode: 503 })
    expect(h.setResponseHeader).toHaveBeenCalledExactlyOnceWith(event, 'Cache-Control', 'no-store')

    h.setResponseHeader.mockClear()
    h.fetch.mockRejectedValueOnce(new Error('network error'))
    await expect(handler(event as never)).rejects.toMatchObject({ statusCode: 503 })
    expect(h.setResponseHeader).toHaveBeenCalledExactlyOnceWith(event, 'Cache-Control', 'no-store')
  })
})
