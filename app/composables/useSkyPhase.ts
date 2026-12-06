import type { SkyPhase } from '~/utils/skyGreeting'
import { getSkyPhase } from '~/utils/skyGreeting'

export interface SkyPhaseOption {
  value: SkyPhase
  label: string
}

export const SKY_PHASE_OPTIONS: readonly SkyPhaseOption[] = [
  { value: 'dawn', label: '拂晓' },
  { value: 'day', label: '晴昼' },
  { value: 'golden', label: '金辉' },
  { value: 'night', label: '星夜' },
] as const

const SKY_PHASE_SET = new Set<string>(SKY_PHASE_OPTIONS.map(option => option.value))
export const SKY_PHASE_STORAGE_KEY = 'ylf:sky-phase:v1'

export function isSkyPhase(value: unknown): value is SkyPhase {
  return typeof value === 'string' && SKY_PHASE_SET.has(value)
}

function getSessionStorage(): Storage | null {
  if (!import.meta.client || typeof window === 'undefined')
    return null
  try {
    return window.sessionStorage
  }
  catch {
    return null
  }
}

/**
 * 协调当地时间自动天色与用户的手动时辰预览。
 * 写入 `<html data-sky-phase>` 后，CSS 令牌与云海背景会同步切换。
 */
export function useSkyPhase() {
  const autoPhase = useState<SkyPhase>('sky_phase_auto', () => 'day')
  const override = useState<SkyPhase | null>('sky_phase_override', () => null)
  const activePhase = computed<SkyPhase>(() => override.value ?? autoPhase.value)
  const isManual = computed(() => override.value !== null)

  function applyToDocument() {
    if (import.meta.client && typeof document !== 'undefined' && document.documentElement.dataset.skyPhase !== activePhase.value)
      document.documentElement.dataset.skyPhase = activePhase.value
  }

  function persistOverride(phase: SkyPhase | null) {
    const storage = getSessionStorage()
    if (!storage)
      return
    try {
      if (phase)
        storage.setItem(SKY_PHASE_STORAGE_KEY, phase)
      else
        storage.removeItem(SKY_PHASE_STORAGE_KEY)
    }
    catch {
      // Ignore blocked or unavailable sessionStorage.
    }
  }

  function setPhase(phase: SkyPhase | null) {
    // Clicking the already-active manual phase toggles back to real-time auto phase.
    const next = phase && override.value === phase ? null : phase
    override.value = next
    persistOverride(next)
    applyToDocument()
  }

  function syncAutoPhase(hour = new Date().getHours()) {
    autoPhase.value = getSkyPhase(hour)
    applyToDocument()
  }

  function restoreOverride() {
    const storage = getSessionStorage()
    if (!storage) {
      override.value = null
      applyToDocument()
      return
    }
    try {
      const saved = storage.getItem(SKY_PHASE_STORAGE_KEY)
      override.value = isSkyPhase(saved) ? saved : null
    }
    catch {
      override.value = null
    }
    applyToDocument()
  }

  return {
    activePhase,
    autoPhase,
    override,
    isManual,
    setPhase,
    syncAutoPhase,
    restoreOverride,
  }
}
