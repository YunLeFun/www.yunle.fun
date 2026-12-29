// @vitest-environment nuxt
import type { AppChangelogResponse } from '../../shared/utils/app-changelog'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { mount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import { shallowRef } from 'vue'
import { useAppChangelogHistory } from '../../app/composables/useAppChangelogHistory'
import { APP_CHANGELOG_SOURCES, publishedChangelogEntries } from '../../shared/utils/app-changelog'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))
mockNuxtImport('useRequestFetch', () => () => request)

const source = APP_CHANGELOG_SOURCES.saier!

function page(versions: number[], nextPage?: number): AppChangelogResponse {
  return {
    ...source,
    stale: false,
    degraded: false,
    fetchedAt: '2026-12-25T00:00:00Z',
    entries: publishedChangelogEntries(versions.map(n => ({
      tag: `studio-v1.0.${n}`,
      title: `v${n}`,
      date: `2026-12-0${n}T00:00:00Z`,
      html: '<p>版本说明</p>',
    })), source),
    nextPage,
  }
}

function timeline() {
  const first = shallowRef(page([3, 2], 2))
  let history!: ReturnType<typeof useAppChangelogHistory>
  const wrapper = mount({
    setup() {
      history = useAppChangelogHistory(first)
      return () => null
    },
  })
  return { first, history, wrapper }
}

beforeEach(() => {
  request.mockReset()
})

it('loads on demand, skips unrelated pages, deduplicates and preserves the first page on retry', async () => {
  request.mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(page([], 3))
    .mockResolvedValueOnce(page([2, 1]))
  const { history, wrapper, first } = timeline()
  expect(request).not.toHaveBeenCalled()
  await history.loadOlder()
  expect(history.loadError.value).toBe(true)
  expect(history.entries.value).toEqual(first.value.entries)
  await Promise.all([history.loadOlder(), history.loadOlder()])
  expect(request.mock.calls.map(([, options]) => options.query.page)).toEqual([2, 2, 3])
  expect(history.entries.value.map(entry => entry.title)).toEqual(['v3', 'v2', 'v1'])
  expect(history.nextPage.value).toBeNull()
  expect(history.loadError.value).toBe(false)
  expect(first.value.entries).toHaveLength(2)
  wrapper.unmount()
})

it('cancels pending requests when leaving the timeline', async () => {
  let finish!: (value: AppChangelogResponse) => void
  request.mockImplementation(() => new Promise((resolve) => {
    finish = resolve
  }))
  const { history, wrapper } = timeline()
  const task = history.loadOlder()
  wrapper.unmount()
  expect(request.mock.calls[0]![1].signal.aborted).toBe(true)
  finish(page([1]))
  await task
  expect(history.entries.value).toHaveLength(2)
})
