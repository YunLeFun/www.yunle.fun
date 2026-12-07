/**
 * Provide clipboard copy with fallback and auto-resetting `copiedKey` / `failedKey` state.
 */
export function useCopyFeedback<K extends string = string>(durationMs = 2000) {
  const copiedKey = shallowRef<K | null>(null)
  const failedKey = shallowRef<K | null>(null)
  let resetTimer: ReturnType<typeof setTimeout> | undefined

  onBeforeUnmount(() => {
    if (resetTimer !== undefined)
      clearTimeout(resetTimer)
  })

  function scheduleReset() {
    if (resetTimer !== undefined)
      clearTimeout(resetTimer)
    resetTimer = setTimeout(() => {
      copiedKey.value = null
      failedKey.value = null
    }, durationMs)
  }

  function legacyCopy(text: string): boolean {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    try {
      textarea.select()
      return document.execCommand('copy')
    }
    catch {
      return false
    }
    finally {
      document.body.removeChild(textarea)
    }
  }

  async function copy(text: string, key: K): Promise<boolean> {
    if (!import.meta.client)
      return false

    let ok = false
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text)
        ok = true
      }
      catch {
        ok = legacyCopy(text)
      }
    }
    else {
      ok = legacyCopy(text)
    }

    if (ok) {
      failedKey.value = null
      copiedKey.value = key
    }
    else {
      copiedKey.value = null
      failedKey.value = key
    }
    scheduleReset()
    return ok
  }

  return {
    copiedKey,
    failedKey,
    copy,
  }
}
