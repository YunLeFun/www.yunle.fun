import type { ContentKind, PublishedContent } from '~~/shared/public-content'
import { validatePublished } from '~~/shared/public-content'

const PUBLIC_CONTENT_CLIENT_TTL_MS = 60_000

export function usePublicContent(kind: ContentKind) {
  const fetchedAtByKind = useState<Record<string, number>>('public-content:fetchedAt', () => ({}))

  return useAsyncData<PublishedContent>(
    `public-content:${kind}`,
    async () => {
      const result = validatePublished(await $fetch(`/api/public-content/${kind}`, { retry: 0 }), kind)
      fetchedAtByKind.value = {
        ...fetchedAtByKind.value,
        [kind]: Date.now(),
      }
      return result
    },
    {
      server: false,
      lazy: true,
      getCachedData(key, nuxtApp) {
        const fetchedAt = fetchedAtByKind.value[kind] ?? 0
        if (Date.now() - fetchedAt >= PUBLIC_CONTENT_CLIENT_TTL_MS)
          return undefined
        return (nuxtApp.payload.data[key] ?? nuxtApp.static.data[key]) as PublishedContent | undefined
      },
    },
  )
}
