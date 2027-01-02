import type { Ref } from 'vue'

/**
 * 为云景写入视差变量：`--px` / `--py` 是鼠标在区域内的位置（-1 到 1），
 * `--scroll` 是区域已滚出视口的像素数。各图层按自己的深度换算位移。
 *
 * 只响应鼠标，触屏不会因为手指按住而晃动；减少动态效果时保持静止。
 * 通过缓存容器尺寸与脏标记避免指针帧与滚动事件中的强制回流。
 */
export function useSkyParallax(
  target: Ref<HTMLElement | null>,
  styleTarget: Ref<HTMLElement | null> = target,
) {
  const osReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const { isPaused: globalMotionPaused } = useMotionPreference()
  const reducedMotion = computed(() => osReducedMotion.value || globalMotionPaused.value)
  let frame = 0
  let pointer = { x: 0, y: 0 }
  let cachedBox: DOMRect | null = null
  let boxDirty = true
  let pointerDirty = false
  let scrollDirty = true
  const isVisible = shallowRef(true)
  let lastPx = ''
  let lastPy = ''
  let lastScroll = ''

  function measureBox(el: HTMLElement) {
    cachedBox = el.getBoundingClientRect()
    boxDirty = false
    return cachedBox
  }

  function write() {
    frame = 0
    const el = target.value
    const styleEl = styleTarget.value ?? el
    if (!el || !styleEl)
      return

    // Read layout geometry before mutating CSS variables to avoid a forced reflow.
    let nextScroll: string | null = null
    if (scrollDirty) {
      scrollDirty = false
      const scrollValue = reducedMotion.value
        ? 0
        : (() => {
            const box = boxDirty || !cachedBox ? measureBox(el) : cachedBox
            return Math.min(Math.max(-box.top, 0), box.height)
          })()
      const scroll = scrollValue.toFixed(1)
      if (scroll !== lastScroll) {
        lastScroll = scroll
        nextScroll = scroll
      }
    }

    if (pointerDirty) {
      pointerDirty = false
      const px = reducedMotion.value ? '0.00' : pointer.x.toFixed(2)
      const py = reducedMotion.value ? '0.00' : pointer.y.toFixed(2)
      if (px !== lastPx) {
        lastPx = px
        styleEl.style.setProperty('--px', px)
      }
      if (py !== lastPy) {
        lastPy = py
        styleEl.style.setProperty('--py', py)
      }
    }

    if (nextScroll !== null)
      styleEl.style.setProperty('--scroll', nextScroll)
  }

  function schedule() {
    if (!frame)
      frame = requestAnimationFrame(write)
  }

  useIntersectionObserver(
    target,
    ([entry]) => {
      isVisible.value = entry?.isIntersecting ?? true
      if (isVisible.value && target.value) {
        if (entry?.boundingClientRect && entry.boundingClientRect.height > 0) {
          cachedBox = entry.boundingClientRect
          boxDirty = false
        }
        else {
          boxDirty = true
        }
        if (window.scrollY > 0 || (lastScroll !== '' && lastScroll !== '0.0')) {
          scrollDirty = true
          schedule()
        }
      }
    },
    { rootMargin: '64px 0px' },
  )

  useResizeObserver(target, () => {
    boxDirty = true
    if (target.value && (window.scrollY > 0 || (lastScroll !== '' && lastScroll !== '0.0'))) {
      scrollDirty = true
      schedule()
    }
  })

  useEventListener(target, 'pointerenter', (event: PointerEvent) => {
    const el = target.value
    if (!el || event.pointerType !== 'mouse' || reducedMotion.value)
      return
    measureBox(el)
  })

  useEventListener(target, 'pointermove', (event: PointerEvent) => {
    const el = target.value
    if (!el || event.pointerType !== 'mouse' || reducedMotion.value)
      return

    const box = boxDirty || !cachedBox ? measureBox(el) : cachedBox
    if (!box.width || !box.height)
      return

    pointer = {
      x: ((event.clientX - box.left) / box.width) * 2 - 1,
      y: ((event.clientY - box.top) / box.height) * 2 - 1,
    }
    pointerDirty = true
    schedule()
  })

  useEventListener(target, 'pointerleave', () => {
    pointer = { x: 0, y: 0 }
    pointerDirty = true
    schedule()
  })

  useEventListener('scroll', () => {
    boxDirty = true
    scrollDirty = true
    if (isVisible.value && target.value)
      schedule()
  }, { passive: true })

  watch(reducedMotion, () => {
    pointerDirty = true
    scrollDirty = true
    if (target.value)
      schedule()
  })

  onScopeDispose(() => {
    cancelAnimationFrame(frame)
    cachedBox = null
  })

  return {
    isVisible: readonly(isVisible),
  }
}
