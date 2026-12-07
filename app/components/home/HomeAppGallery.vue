<script setup lang="ts">
import type { SsoAccountState, SsoExplorerApp } from '~/types/app-explorer'
import { ArrowLeftRightIcon, ShuffleIcon } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted, shallowRef } from 'vue'
import HomeAppCard from './HomeAppCard.vue'

const props = withDefaults(defineProps<{
  apps: SsoExplorerApp[]
  account: SsoAccountState
  reducedMotion?: boolean
}>(), { reducedMotion: false })

const appRail = shallowRef<HTMLElement | null>(null)
const arrivedLeft = shallowRef(true)
const arrivedRight = shallowRef(false)
const scrollProgress = shallowRef(0)
const highlightedAppId = shallowRef<string | null>(null)
const randomAnnouncement = shallowRef('')
let highlightTimer: ReturnType<typeof setTimeout> | undefined

function syncRailMetrics() {
  const rail = appRail.value
  if (!rail)
    return
  const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth)
  const left = rail.scrollLeft
  arrivedLeft.value = left <= 1
  arrivedRight.value = maxScroll <= 1 || left >= maxScroll - 1
  scrollProgress.value = maxScroll > 1 ? Math.min(1, Math.max(0, left / maxScroll)) : 1
}

useResizeObserver(appRail, syncRailMetrics)
useEventListener(appRail, 'scroll', syncRailMetrics, { passive: true })
onMounted(syncRailMetrics)

onBeforeUnmount(() => {
  clearTimeout(highlightTimer)
})

const accountLabel = computed(() => {
  if (props.account.status === 'authenticated')
    return '已连接 · 个人中心'
  if (props.account.status === 'pending')
    return '正在确认账号'
  return '登录后连接应用'
})

function scrollApps(direction: -1 | 1) {
  const rail = appRail.value
  if (!rail)
    return

  const card = rail.firstElementChild as HTMLElement | null
  const step = card ? card.offsetWidth + Number.parseFloat(getComputedStyle(rail).columnGap) : rail.clientWidth
  rail.scrollBy({ left: direction * step, behavior: props.reducedMotion ? 'auto' : 'smooth' })
}

function pickRandomApp() {
  if (!props.apps.length)
    return
  const pool = props.apps.length > 1
    ? props.apps.filter(app => app.appId !== highlightedAppId.value)
    : props.apps
  const chosen = pool[Math.floor(Math.random() * pool.length)]
  if (!chosen)
    return

  highlightedAppId.value = chosen.appId
  randomAnnouncement.value = `已为你随机选中 ${chosen.name}，${chosen.description}`
  clearTimeout(highlightTimer)
  highlightTimer = setTimeout(() => {
    highlightedAppId.value = null
  }, 1800)

  const rail = appRail.value
  const card = rail?.querySelector<HTMLElement>(`[data-testid="sso-app-${chosen.appId}"]`)
  if (rail && card) {
    const targetLeft = Math.max(0, card.offsetLeft - rail.clientWidth / 2 + card.offsetWidth / 2)
    rail.scrollTo({ left: targetLeft, behavior: props.reducedMotion ? 'auto' : 'smooth' })
    const link = card.querySelector<HTMLAnchorElement>('.home-app-card__link')
    if (link) {
      link.focus({ preventScroll: true })
      const rect = link.getBoundingClientRect()
      const headerOffset = 80
      const deltaY = rect.top < headerOffset
        ? rect.top - headerOffset
        : rect.bottom > window.innerHeight - 16
          ? rect.bottom - window.innerHeight + 16
          : 0
      if (deltaY !== 0 && typeof window.scrollBy === 'function')
        window.scrollBy({ top: deltaY, behavior: props.reducedMotion ? 'auto' : 'smooth' })
    }
  }
}
</script>

<template>
  <div class="home-app-gallery">
    <header class="home-app-gallery__header">
      <div class="home-app-gallery__intro">
        <span class="home-app-gallery__mark" aria-hidden="true">
          <Icon name="i-lucide-cloud" />
        </span>
        <div>
          <h3>每一朵云，都有新发现</h3>
          <p>{{ apps.length }} 个应用，使用同一个云乐坊账号</p>
        </div>
      </div>

      <NuxtLink :to="account.to" class="home-app-gallery__account" data-testid="sso-account-cloud">
        <MemberAvatar
          v-if="account.status === 'authenticated'"
          :src="account.avatar || '/app-icons/home-brand-mark.svg'"
          :alt="account.displayName"
          size="sm"
        />
        <img v-else src="/app-icons/home-brand-mark.svg" alt="" width="36" height="36">
        <span>
          <strong>{{ account.status === 'authenticated' ? account.displayName : '云乐坊账号' }}</strong>
          <span>{{ accountLabel }}</span>
        </span>
        <Icon name="i-lucide-arrow-up-right" aria-hidden="true" />
      </NuxtLink>
    </header>

    <div
      ref="appRail"
      class="home-app-gallery__apps"
      :data-fade-left="!arrivedLeft ? '' : undefined"
      :data-fade-right="!arrivedRight ? '' : undefined"
      role="region"
      aria-label="支持统一账号的应用，可左右滚动浏览"
      tabindex="0"
    >
      <HomeAppCard
        v-for="(app, index) in apps"
        :key="app.appId"
        :app="app"
        :highlighted="highlightedAppId === app.appId"
        :style="{ '--i': index }"
      />
    </div>

    <footer class="home-app-gallery__footer">
      <p>
        <ArrowLeftRightIcon aria-hidden="true" />
        左右浏览，找到你的下一朵云
      </p>

      <div class="home-app-gallery__progress" role="presentation">
        <span :style="{ transform: `scaleX(${Math.max(0.12, scrollProgress)})` }" />
      </div>

      <div class="home-app-gallery__controls" aria-label="应用浏览控制">
        <span class="sr-only" aria-live="polite" data-testid="gallery-random-announcement">{{ randomAnnouncement }}</span>
        <button
          type="button"
          class="home-app-gallery__shuffle"
          data-testid="gallery-random-app"
          aria-label="手气不错，随机逛一朵云"
          title="手气不错，随机逛一朵云"
          @click="pickRandomApp"
        >
          <ShuffleIcon aria-hidden="true" />
          <span>手气不错</span>
        </button>
        <button type="button" aria-label="浏览前面的应用" :disabled="arrivedLeft" @click="scrollApps(-1)">
          <Icon name="i-lucide-arrow-left" aria-hidden="true" />
        </button>
        <button type="button" aria-label="浏览后面的应用" :disabled="arrivedRight" @click="scrollApps(1)">
          <Icon name="i-lucide-arrow-right" aria-hidden="true" />
        </button>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.home-app-gallery {
  --gallery-inset: var(--ylf-stage-inset);
  overflow: hidden;
  border: 1px solid var(--ylf-mat-stage-border);
  border-radius: var(--ylf-radius-stage);
  background: var(--ylf-mat-stage-bg);
  box-shadow: var(--ylf-paper-card-shadow);
}

.home-app-gallery__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.5rem;
  padding: 1.5rem var(--gallery-inset);
}

.home-app-gallery__intro {
  display: flex;
  align-items: center;
  gap: 0.85rem;
}

.home-app-gallery__mark {
  display: grid;
  width: 2.75rem;
  height: 2.75rem;
  flex: none;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--ui-primary) 14%, var(--ui-border-muted));
  border-radius: 0.9rem;
  background: var(--ui-bg-elevated);
  color: var(--ui-primary);
}

.home-app-gallery__mark :deep(svg) {
  width: 1.4rem;
  height: 1.4rem;
}

.home-app-gallery__intro h3 {
  color: var(--ui-text-highlighted);
  font-size: 1rem;
  font-weight: 650;
  letter-spacing: -0.02em;
}

.home-app-gallery__intro p {
  margin-top: 0.3rem;
  color: var(--ui-text-muted);
  font-size: 0.75rem;
}

.home-app-gallery__account {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 0.65rem;
  border: 1px solid var(--ui-border-muted);
  border-radius: 1rem;
  padding: 0.6rem 0.85rem;
  background: var(--ui-bg-elevated);
  box-shadow: var(--ylf-paper-shadow-sm);
  transition:
    border-color var(--ylf-duration-fast) var(--ylf-ease-standard),
    box-shadow var(--ylf-duration-fast) var(--ylf-ease-standard),
    translate var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.home-app-gallery__account > img {
  width: 2.25rem;
  height: 2.25rem;
  border: 1px solid var(--ui-border-muted);
  border-radius: 0.75rem;
}

.home-app-gallery__account > span {
  display: grid;
  min-width: 0;
  gap: 0.15rem;
}

.home-app-gallery__account strong {
  overflow: hidden;
  color: var(--ui-text-highlighted);
  font-size: 0.8rem;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.home-app-gallery__account > span > span {
  color: var(--ui-primary);
  font-size: 0.65rem;
}

.home-app-gallery__account > :deep(svg) {
  width: 1rem;
  height: 1rem;
  flex: none;
  margin-left: 0.5rem;
  color: var(--ui-text-muted);
}

@media (hover: hover) and (pointer: fine) {
  .home-app-gallery__account:hover {
    border-color: var(--ylf-ring);
    box-shadow: var(--ylf-paper-card-shadow-hover);
    translate: 0 -1px;
  }
}

.home-app-gallery__account:active {
  box-shadow: var(--ylf-paper-card-shadow-active);
  translate: -1px 1.5px;
  transition-duration: 90ms;
  transition-timing-function: ease-out;
}

.home-app-gallery__apps {
  position: relative;
  display: grid;
  grid-auto-columns: calc((100% - 2 * var(--gallery-inset) - 3 * 0.85rem) / 4);
  grid-auto-flow: column;
  grid-template-rows: repeat(2, minmax(14rem, auto));
  gap: 0.85rem;
  overflow-x: auto;
  overscroll-behavior-inline: contain;
  padding: 0.25rem var(--gallery-inset) 0.65rem;
  scroll-padding-inline: var(--gallery-inset);
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
}

.home-app-gallery__apps[data-fade-left] {
  mask-image: linear-gradient(90deg, transparent, #000 2rem);
}

.home-app-gallery__apps[data-fade-right] {
  mask-image: linear-gradient(90deg, #000 calc(100% - 2rem), transparent);
}

.home-app-gallery__apps[data-fade-left][data-fade-right] {
  mask-image: linear-gradient(90deg, transparent, #000 2rem, #000 calc(100% - 2rem), transparent);
}

.home-app-gallery__apps::-webkit-scrollbar {
  display: none;
}

.home-app-gallery__apps > * {
  scroll-snap-align: start;
}

.home-app-gallery__apps:focus-visible {
  outline: 2px solid var(--ylf-ring);
  outline-offset: -2px;
}

.home-app-gallery__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.5rem var(--gallery-inset) 1.1rem;
}

.home-app-gallery__footer p {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--ui-text-muted);
  font-size: 0.75rem;
}

.home-app-gallery__footer p :deep(svg) {
  width: 1rem;
  height: 1rem;
}

.home-app-gallery__progress {
  position: relative;
  display: none;
  width: 6rem;
  height: 0.25rem;
  overflow: hidden;
  border-radius: 999px;
  background: color-mix(in srgb, var(--ui-primary) 14%, transparent);
}

.home-app-gallery__progress span {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  background: var(--ui-primary);
  transform-origin: 0 50%;
  transition: transform var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.home-app-gallery__controls {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.home-app-gallery__controls button {
  display: grid;
  width: 2.75rem;
  height: 2.75rem;
  place-items: center;
  border: 1px solid var(--ui-border);
  border-radius: 50%;
  background: var(--ui-bg-elevated);
  box-shadow: var(--ylf-paper-shadow-sm);
  color: var(--ui-text-highlighted);
  transition:
    background-color 180ms ease,
    border-color 180ms ease,
    box-shadow var(--ylf-duration-fast) var(--ylf-ease-standard),
    translate var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.home-app-gallery__controls .home-app-gallery__shuffle {
  display: inline-flex;
  width: auto;
  gap: 0.35rem;
  padding-inline: 0.9rem;
  border-radius: 999px;
  color: var(--ui-primary);
  font-size: 0.75rem;
  font-weight: 600;
}

@media (hover: hover) and (pointer: fine) {
  .home-app-gallery__controls button:hover:not(:disabled) {
    border-color: var(--ylf-ring);
    background: var(--ylf-surface-hover);
    box-shadow: -2px 5px 0 color-mix(in srgb, var(--ylf-paper-shadow-color) 28%, transparent);
    translate: 0 -1px;
  }
}

.home-app-gallery__controls button:active:not(:disabled) {
  box-shadow: 0 1px 1px color-mix(in srgb, var(--ylf-paper-ui-shadow) 24%, transparent);
  translate: -1px 1.5px;
  transition-duration: 90ms;
  transition-timing-function: ease-out;
}

.home-app-gallery__controls button:disabled {
  box-shadow: none;
  opacity: 0.35;
}

.home-app-gallery__controls :deep(svg) {
  width: 1rem;
  height: 1rem;
}

@media (min-width: 768px) {
  .home-app-gallery__progress {
    display: block;
  }
}

@media (max-width: 1023px) {
  .home-app-gallery__apps {
    grid-auto-columns: calc((100% - 2 * var(--gallery-inset) - 2 * 0.85rem) / 3);
  }
}

@media (max-width: 767px) {
  .home-app-gallery {
    border-radius: var(--ylf-radius-tile);
  }

  .home-app-gallery__header {
    align-items: stretch;
    flex-direction: column;
    gap: 1.15rem;
    padding-block: 1.25rem;
  }

  .home-app-gallery__intro h3 {
    font-size: 0.95rem;
  }

  .home-app-gallery__account > span {
    flex: 1;
  }

  .home-app-gallery__apps {
    grid-auto-columns: min(76vw, 17rem);
    grid-template-rows: minmax(14rem, auto);
  }

  .home-app-gallery__footer {
    flex-wrap: wrap;
    gap: 0.75rem;
    padding-top: 0.65rem;
  }

  .home-app-gallery__progress {
    order: -1;
    display: block;
    width: 100%;
    height: 0.2rem;
  }

  .home-app-gallery__footer p {
    max-width: 11.5rem;
    font-size: 0.75rem;
  }

  .home-app-gallery__controls .home-app-gallery__shuffle span {
    display: none;
  }

  .home-app-gallery__controls .home-app-gallery__shuffle {
    width: 2.75rem;
    padding-inline: 0;
    justify-content: center;
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-app-gallery__account,
  .home-app-gallery__controls button,
  .home-app-gallery__progress span {
    transition: none;
  }

  .home-app-gallery__account:hover,
  .home-app-gallery__account:active,
  .home-app-gallery__controls button:hover,
  .home-app-gallery__controls button:active {
    translate: none;
  }
}
</style>
