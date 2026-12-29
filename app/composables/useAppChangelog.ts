import type { AppChangelogResponse, AppChangelogSource } from '#shared/utils/app-changelog'
import { resolveAppChangelogSnapshot } from '~/utils/app-changelog-snapshot'

/** Keep the server preview on screen while joining a slow refresh once. */
export function useAppChangelog(source: AppChangelogSource) {
  const result = useAsyncData(
    `app-changelog:${source.slug}`,
    () => $fetch<AppChangelogResponse>('/api/app-changelog', {
      query: { slug: source.slug, mode: 'preview' },
    }),
  )

  const controller = new AbortController()
  onBeforeUnmount(() => controller.abort())
  onMounted(async () => {
    const { data } = result
    const preview = data.value
    data.value = resolveAppChangelogSnapshot(source, preview)
    if (!preview?.pending && !preview?.stale && !(preview?.degraded && preview.entries.length))
      return
    const updated = await $fetch<AppChangelogResponse>('/api/app-changelog', {
      query: { slug: source.slug, mode: 'wait' },
      retry: 0,
      timeout: 7000,
      signal: controller.signal,
    }).catch(() => null)
    if (controller.signal.aborted)
      return
    if (data.value?.pending) {
      data.value = updated
        ? resolveAppChangelogSnapshot(source, updated)
        : { ...data.value, pending: false, degraded: true }
      return
    }
    if (!updated || updated.degraded || !updated.entries.length || !updated.fetchedAt)
      return
    if (data.value?.fetchedAt && Date.parse(updated.fetchedAt) < Date.parse(data.value.fetchedAt))
      return
    data.value = resolveAppChangelogSnapshot(source, updated)
  })
  return result
}
