import type { MaybeRefOrGetter, Ref } from 'vue'
import {
  getUsernameRuleChecks,
  getUsernameValidationError,
  normalizeUsername,
} from '~/utils/username'

export type UsernameAvailabilityStatus = 'idle' | 'invalid' | 'checking' | 'available' | 'taken' | 'error'

const AVAILABILITY_DEBOUNCE_MS = 320

/**
 * Real-time debounced username format and availability validation.
 */
export function useUsernameAvailability(
  input: Ref<string>,
  currentUserId: MaybeRefOrGetter<string | null | undefined>,
) {
  const profileApi = useUserProfile()
  const normalized = computed(() => normalizeUsername(input.value))
  const validationError = computed(() => (normalized.value ? getUsernameValidationError(normalized.value) : ''))
  const ruleChecks = computed(() => getUsernameRuleChecks(normalized.value))
  const status = ref<UsernameAvailabilityStatus>('idle')

  let timer: ReturnType<typeof setTimeout> | undefined
  let latestRequestId = 0

  function clearTimer() {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
  }

  function reset() {
    clearTimer()
    latestRequestId += 1
    status.value = 'idle'
  }

  watch([normalized, () => toValue(currentUserId)], ([value, ownId]) => {
    clearTimer()
    const requestId = ++latestRequestId

    if (!value) {
      status.value = 'idle'
      return
    }
    if (validationError.value) {
      status.value = 'invalid'
      return
    }
    if (typeof profileApi?.getProfile !== 'function') {
      status.value = 'idle'
      return
    }

    status.value = 'checking'
    timer = setTimeout(async () => {
      try {
        const existing = await profileApi.getProfile(
          { login: value },
          { bypassCache: true, throwOnError: true },
        )
        if (requestId !== latestRequestId)
          return
        status.value = existing && existing.userId !== ownId ? 'taken' : 'available'
      }
      catch {
        if (requestId === latestRequestId)
          status.value = 'error'
      }
    }, AVAILABILITY_DEBOUNCE_MS)
  })

  const canSubmit = computed(() =>
    Boolean(normalized.value)
    && !validationError.value
    && status.value !== 'taken',
  )

  onScopeDispose(() => {
    reset()
  })

  return {
    normalized,
    validationError,
    ruleChecks,
    status,
    canSubmit,
    reset,
  }
}
