import type { MaybeRefOrGetter } from 'vue'
import { normalizeAvatarSource } from '~/utils/avatar'

/** Resolve public avatars synchronously without creating temporary signatures. */
export function useAvatarUrl(source: MaybeRefOrGetter<string | null | undefined>) {
  return computed(() => normalizeAvatarSource(toValue(source)) ?? undefined)
}
