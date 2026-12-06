import type { Directive } from 'vue'

const observers = new WeakMap<Element, IntersectionObserver>()
const pending = new Map<HTMLElement, number>()
let revealFrame = 0

function flushRevealQueue() {
  revealFrame = 0
  if (typeof IntersectionObserver === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    pending.clear()
    return
  }

  const threshold = window.innerHeight * 0.9
  const entries = [...pending.entries()]
  pending.clear()

  // Batch all getBoundingClientRect reads before mutating styles/classes to avoid layout thrashing.
  const toReveal: Array<{ el: HTMLElement, delay: number }> = []
  for (const [el, delay] of entries) {
    if (!el.isConnected)
      continue
    if (el.getBoundingClientRect().top >= threshold)
      toReveal.push({ el, delay })
  }

  for (const { el, delay } of toReveal) {
    el.style.setProperty('--reveal-delay', `${delay}ms`)
    el.classList.add('ylf-reveal')

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting)
        return
      el.classList.add('ylf-reveal--in')
      observer.disconnect()
      observers.delete(el)
    }, { rootMargin: '0px 0px -12% 0px' })

    observer.observe(el)
    observers.set(el, observer)
  }
}

function scheduleReveal(el: HTMLElement, delay: number) {
  pending.set(el, delay)
  if (!revealFrame && typeof requestAnimationFrame !== 'undefined')
    revealFrame = requestAnimationFrame(flushRevealQueue)
}

/**
 * 区块进入视口时轻轻浮起：`v-reveal` 或 `v-reveal="120"`（延迟毫秒）。
 *
 * 内容默认可见：服务端渲染、脚本未执行、首屏已可见或系统要求减少动态效果时都不会隐藏。
 * 只有挂载时仍在视口下方的元素才进入待揭示状态。
 */
export const vReveal: Directive<HTMLElement, number | undefined> = {
  mounted(el, binding) {
    if (typeof IntersectionObserver === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches)
      return
    scheduleReveal(el, binding.value ?? 0)
  },
  unmounted(el) {
    pending.delete(el)
    observers.get(el)?.disconnect()
    observers.delete(el)
  },
}
