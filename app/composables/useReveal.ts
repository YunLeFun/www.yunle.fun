import type { Directive } from 'vue'

const pending = new Map<HTMLElement, number>()
let sharedObserver: IntersectionObserver | null = null
let revealFrame = 0

function getObserver() {
  if (sharedObserver)
    return sharedObserver
  sharedObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting)
        continue
      entry.target.classList.add('ylf-reveal--in')
      sharedObserver?.unobserve(entry.target)
    }
  }, { rootMargin: '0px 0px -12% 0px' })
  return sharedObserver
}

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

  if (!toReveal.length)
    return

  const observer = getObserver()
  for (const { el, delay } of toReveal) {
    el.style.setProperty('--reveal-delay', `${delay}ms`)
    el.classList.add('ylf-reveal')
    observer.observe(el)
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
    sharedObserver?.unobserve(el)
  },
}
