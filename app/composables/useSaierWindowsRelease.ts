import { resolveSaierWindowsRelease, saierManifestUrl, saierWindowsFallback } from '~/utils/saier-release'

/** SSR always has working GitHub links. Upgrade both together after hydration. */
export function useSaierWindowsRelease(enabled: () => boolean) {
  const release = shallowRef(saierWindowsFallback)
  if (import.meta.client) {
    watch(enabled, async (active, _, onCleanup) => {
      release.value = saierWindowsFallback
      if (!active)
        return
      const controller = new AbortController()
      onCleanup(() => controller.abort())
      const manifest = await $fetch<unknown>(saierManifestUrl, {
        signal: controller.signal,
        timeout: 4000,
        retry: 0,
        credentials: 'omit',
      }).catch(() => null)
      if (!controller.signal.aborted)
        release.value = resolveSaierWindowsRelease(manifest)
    }, { immediate: true })
  }
  return computed(() => enabled() ? release.value : null)
}
