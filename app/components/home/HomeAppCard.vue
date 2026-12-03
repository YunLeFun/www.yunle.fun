<script setup lang="ts">
import type { SsoExplorerApp } from '~/types/app-explorer'
import AppProductIcon from '~/components/apps/AppProductIcon.vue'

withDefaults(defineProps<{
  app: SsoExplorerApp
  highlighted?: boolean
}>(), {
  highlighted: false,
})

let tiltFrame = 0
let activeEl: HTMLElement | null = null
let cachedBox: DOMRect | null = null
let pendingCoords = { clientX: 0, clientY: 0 }
let stopScrollInvalidate: (() => void) | undefined

function invalidateBounds() {
  cachedBox = null
}

function attachHoverScrollInvalidation() {
  if (stopScrollInvalidate || !import.meta.client)
    return
  window.addEventListener('scroll', invalidateBounds, { passive: true, capture: true })
  window.addEventListener('resize', invalidateBounds, { passive: true })
  stopScrollInvalidate = () => {
    window.removeEventListener('scroll', invalidateBounds, true)
    window.removeEventListener('resize', invalidateBounds)
    stopScrollInvalidate = undefined
  }
}

function detachHoverScrollInvalidation() {
  stopScrollInvalidate?.()
}

function applyTilt() {
  tiltFrame = 0
  if (!activeEl)
    return
  const box = cachedBox ?? (cachedBox = activeEl.getBoundingClientRect())
  if (!box.width || !box.height)
    return
  const x = (pendingCoords.clientX - box.left) / box.width
  const y = (pendingCoords.clientY - box.top) / box.height
  activeEl.style.setProperty('--ry', `${((x - 0.5) * 10).toFixed(2)}deg`)
  activeEl.style.setProperty('--rx', `${((0.5 - y) * 8).toFixed(2)}deg`)
  activeEl.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`)
  activeEl.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`)
}

function cacheBounds(event: PointerEvent) {
  if (event.pointerType !== 'mouse')
    return
  activeEl = event.currentTarget as HTMLElement
  cachedBox = activeEl.getBoundingClientRect()
  attachHoverScrollInvalidation()
}

// 鼠标经过时卡片朝指针微微倾斜，并在表面扫过一道光。触屏保持平放。
function tilt(event: PointerEvent) {
  if (event.pointerType !== 'mouse')
    return
  const el = event.currentTarget as HTMLElement
  if (activeEl !== el) {
    activeEl = el
    cachedBox = el.getBoundingClientRect()
    attachHoverScrollInvalidation()
  }
  pendingCoords = { clientX: event.clientX, clientY: event.clientY }
  if (!tiltFrame)
    tiltFrame = requestAnimationFrame(applyTilt)
}

function untilt(event: PointerEvent) {
  cancelAnimationFrame(tiltFrame)
  tiltFrame = 0
  activeEl = null
  cachedBox = null
  detachHoverScrollInvalidation()
  const el = event.currentTarget as HTMLElement
  el.style.setProperty('--ry', '0deg')
  el.style.setProperty('--rx', '0deg')
}

onBeforeUnmount(() => {
  cancelAnimationFrame(tiltFrame)
  detachHoverScrollInvalidation()
  activeEl = null
  cachedBox = null
})
</script>

<template>
  <article
    class="home-app-card"
    :class="{ 'is-highlighted': highlighted }"
    :style="{ '--app-accent': app.accent }"
    :data-testid="`sso-app-${app.appId}`"
    @pointerenter="cacheBounds"
    @pointermove="tilt"
    @pointerleave="untilt"
  >
    <a :href="app.origin" target="_blank" rel="noopener noreferrer" class="home-app-card__link">
      <span class="home-app-card__art" aria-hidden="true">
        <Icon name="i-lucide-cloud" class="home-app-card__cloud" />
        <AppProductIcon :app="app" class="home-app-card__logo" />
        <span class="home-app-card__arrow">
          <Icon name="i-lucide-arrow-up-right" />
        </span>
      </span>
      <span class="home-app-card__copy">
        <strong>{{ app.name }}</strong>
        <span class="home-app-card__description">{{ app.description }}</span>
        <span class="home-app-card__status">
          <Icon name="i-lucide-badge-check" aria-hidden="true" />
          统一账号
        </span>
      </span>
      <span class="sr-only">，在新标签页打开</span>
    </a>
    <NuxtLink
      v-if="app.detailSlug"
      :to="`/apps/${app.detailSlug}`"
      class="home-app-card__detail"
      :aria-label="`查看 ${app.name} 的站内详情`"
    >
      详情
      <Icon name="i-lucide-arrow-right" aria-hidden="true" />
    </NuxtLink>
  </article>
</template>

<style scoped>
.home-app-card {
  position: relative;
  min-width: 0;
  border: 1px solid var(--ui-border-muted);
  border-radius: var(--ylf-radius-tile);
  background: var(--ui-bg-elevated);
  box-shadow: var(--ylf-elev-card);
  transform: perspective(900px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg));
  transition:
    border-color 180ms ease,
    box-shadow 180ms ease,
    translate var(--ylf-duration-slow) var(--ylf-ease-spring),
    transform var(--ylf-duration-slow) var(--ylf-ease-spring),
    scale var(--ylf-duration-slow) var(--ylf-ease-spring);
  animation: home-card-in 800ms var(--ylf-ease-spring) calc(var(--i, 0) * 45ms) backwards;
}

@keyframes home-card-in {
  from {
    opacity: 0;
    translate: 0 1.5rem;
    scale: 0.92;
  }
}

/* 指针位置的柔光，只在悬停时出现。 */
.home-app-card::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: radial-gradient(circle at var(--gx, 50%) var(--gy, 0%), rgb(255 255 255 / 45%), transparent 55%);
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.dark .home-app-card::after {
  background: radial-gradient(circle at var(--gx, 50%) var(--gy, 0%), rgb(255 255 255 / 10%), transparent 55%);
}

.home-app-card__link {
  display: flex;
  height: 100%;
  flex-direction: column;
  gap: 0.85rem;
  border-radius: inherit;
  padding: 0.55rem;
  scroll-margin-top: 5rem;
}

.home-app-card__art {
  position: relative;
  display: grid;
  height: 6.25rem;
  flex: none;
  place-items: center;
  overflow: hidden;
  border-radius: var(--ylf-radius-art);
  background: color-mix(in srgb, var(--app-accent) 9%, var(--ui-bg-muted));
}

.home-app-card__cloud {
  position: absolute;
  right: -1.25rem;
  bottom: -1.3rem;
  width: 8rem;
  height: 8rem;
  color: color-mix(in srgb, var(--app-accent) 9%, transparent);
  stroke-width: 0.75;
  transition: transform 1200ms var(--ylf-ease-standard);
}

.home-app-card__logo {
  z-index: 1;
  font-size: 1.2rem;
  transition: transform var(--ylf-duration-slow) var(--ylf-ease-spring);
}

.home-app-card__arrow {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  display: grid;
  width: 1.75rem;
  height: 1.75rem;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--ui-border-muted) 55%, transparent);
  border-radius: 50%;
  background: color-mix(in srgb, var(--ui-bg-elevated) 70%, transparent);
  color: var(--ui-text-muted);
  transition:
    color 180ms ease,
    background-color 180ms ease;
}

.home-app-card__arrow :deep(svg) {
  width: 0.85rem;
  height: 0.85rem;
}

.home-app-card__copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  padding: 0 0.55rem 0.5rem;
}

.home-app-card__copy strong {
  color: var(--ui-text-highlighted);
  font-size: 0.95rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.home-app-card__description {
  margin-top: 0.3rem;
  color: var(--ui-text-muted);
  font-size: 0.75rem;
  line-height: 1.65;
}

.home-app-card__status {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  margin-top: auto;
  padding-top: 0.85rem;
  color: var(--ui-text-muted);
  font-size: 0.65rem;
}

.home-app-card__status :deep(svg) {
  width: 0.85rem;
  height: 0.85rem;
  color: var(--ui-primary);
}

.home-app-card__detail {
  position: absolute;
  right: 1.1rem;
  bottom: 0.35rem;
  display: inline-flex;
  min-height: 2.75rem;
  min-width: 3rem;
  align-items: center;
  gap: 0.2rem;
  border-radius: 0.3rem;
  color: var(--ui-primary);
  font-size: 0.7rem;
}

.home-app-card__detail :deep(svg) {
  width: 0.75rem;
  height: 0.75rem;
}

.home-app-card:hover,
.home-app-card:focus-within {
  border-color: color-mix(in srgb, var(--app-accent) 35%, var(--ui-border));
  box-shadow: 0 8px 20px -10px color-mix(in srgb, var(--app-accent) 25%, transparent);
}

.home-app-card.is-highlighted,
.home-app-card.is-highlighted:focus-within {
  border-color: color-mix(in srgb, var(--app-accent) 70%, var(--ui-primary));
  box-shadow:
    0 0 0 3px color-mix(in srgb, var(--app-accent) 28%, transparent),
    var(--ylf-elev-card-hover);
  translate: 0 -4px;
}

.home-app-card__link:hover .home-app-card__logo {
  transform: translateY(-4px) scale(1.1) rotate(-5deg);
}

.home-app-card__link:hover .home-app-card__cloud {
  transform: translateX(-1.25rem);
}

/* 按下时像戳云一样轻轻压下，松开后软弹回来。 */
.home-app-card:active {
  scale: 0.97;
}

@media (hover: hover) and (pointer: fine) {
  .home-app-card:hover::after {
    opacity: 1;
  }
}

.home-app-card__link:hover .home-app-card__arrow {
  background: var(--ui-bg-elevated);
  color: var(--app-accent);
}

.home-app-card__link:focus-visible,
.home-app-card__detail:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 3px;
}

@media (prefers-reduced-motion: reduce) {
  .home-app-card,
  .home-app-card__logo,
  .home-app-card__cloud,
  .home-app-card__arrow {
    transition: none;
  }

  .home-app-card,
  .home-app-card:active,
  .home-app-card.is-highlighted {
    transform: none;
    translate: none;
    animation: none;
    scale: none;
  }

  .home-app-card__link:hover .home-app-card__logo,
  .home-app-card__link:hover .home-app-card__cloud {
    transform: none;
  }
}
</style>
