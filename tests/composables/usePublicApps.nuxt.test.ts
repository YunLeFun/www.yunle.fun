// @vitest-environment nuxt
import type { AppRecord } from '../../app/types/app'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePublicApps } from '../../app/composables/usePublicApps'

const { requestFetch } = vi.hoisted(() => ({
  requestFetch: vi.fn(),
}))

mockNuxtImport('useRequestFetch', () => () => requestFetch)

function makeApp(slug: string, overrides: Partial<AppRecord> = {}): AppRecord {
  return {
    _id: slug,
    ownerLogin: 'YunYouJun',
    name: slug,
    slug,
    isPublic: true,
    isOfficial: true,
    createdAt: 1,
    updatedAt: 2,
    ...overrides,
  }
}

describe('usePublicApps direct browser fetch', () => {
  beforeEach(() => {
    requestFetch.mockReset()
  })

  it('fetches public official apps directly from api.yunle.fun on client and filters non-official items', async () => {
    requestFetch.mockResolvedValueOnce({
      items: [
        makeApp('cook', { isOfficial: true }),
        makeApp('community', { ownerLogin: 'other-user', isOfficial: false }),
      ],
    })

    const result = await usePublicApps().getOfficialApps()

    expect(requestFetch).toHaveBeenCalledWith('https://api.yunle.fun/v1/apps/public', {
      timeout: 5_000,
      retry: 1,
    })
    expect(result.map(item => item.slug)).toEqual(['cook'])
  })
})
