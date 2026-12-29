import type { AppChangelogEntry, AppChangelogResponse } from '#shared/utils/app-changelog'
import { mergeChangelogEntries } from '#shared/utils/app-changelog'

/** Keep older pages out of the SSR payload and the browser's last-good first page. */
export function useAppChangelogHistory(first: Ref<AppChangelogResponse | undefined>) {
  const request = useRequestFetch()
  const older = shallowRef<AppChangelogEntry[]>([])
  const loading = shallowRef(false)
  const loadError = shallowRef(false)
  const cursor = shallowRef<number | null>()
  const nextPage = computed(() => cursor.value === undefined ? first.value?.nextPage : cursor.value)
  const entries = computed(() => {
    const recent = first.value?.entries ?? []
    if (!older.value.length)
      return recent

    // A release published between requests can shift the last item onto the next page.
    const seen = new Set<string>()
    const released = [...recent, ...older.value].filter((entry) => {
      const key = entry.tag ?? entry.id
      if (entry.upcoming || seen.has(key))
        return false
      seen.add(key)
      return true
    })
    return mergeChangelogEntries(recent.filter(entry => entry.upcoming), released)
  })
  const controller = new AbortController()
  onBeforeUnmount(() => controller.abort())

  async function loadOlder() {
    if (!first.value || !nextPage.value || loading.value)
      return
    const slug = first.value.slug
    loading.value = true
    loadError.value = false
    try {
      // Products sharing a repository can have several pages of unrelated tags.
      // Bound each interaction even if the entire archive belongs to another app.
      for (let count = 0; count < 3 && nextPage.value; count++) {
        const page: number = nextPage.value
        const result = await request<AppChangelogResponse>('/api/app-changelog', {
          query: { slug, page },
          retry: 0,
          timeout: 7000,
          signal: controller.signal,
        })
        if (controller.signal.aborted)
          return
        if (result.degraded || result.slug !== slug)
          throw new Error('Unavailable release history')
        cursor.value = result.nextPage === page + 1 ? result.nextPage : null
        if (result.entries.length) {
          older.value = [...older.value, ...result.entries]
          break
        }
      }
    }
    catch {
      if (!controller.signal.aborted)
        loadError.value = true
    }
    finally {
      loading.value = false
    }
  }

  return { entries, nextPage, loadOlder, loading, loadError }
}
