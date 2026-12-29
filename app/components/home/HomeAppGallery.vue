<script setup lang="ts">
import type { SsoAccountState, SsoExplorerApp } from '~/types/app-explorer'
import YlfCloud from '@yunlefun/vue/components/YlfCloud.vue'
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
    <NuxtLink :to="account.to" class="home-app-gallery__account" data-testid="sso-account-cloud">
      <MemberAvatar
        v-if="account.status === 'authenticated'"
        :src="account.avatar || '/app-icons/home-brand-mark.svg'"
        :alt="account.displayName"
        size="sm"
      />
      <YlfCloud v-else face shape="billow" class="home-app-gallery__cloud" />
      <span>
        <strong>{{ account.status === 'authenticated' ? account.displayName : '云乐坊账号' }}</strong>
        <span>{{ accountLabel }}</span>
      </span>
      <Icon name="i-lucide-arrow-up-right" aria-hidden="true" />
    </NuxtLink>

    <div
      ref="appRail"
      class="home-app-gallery__apps"
      role="region"
      aria-label="支持统一账号的应用，可左右滚动浏览"
      tabindex="0"
    >
      <HomeAppCard
        v-for="(app, index) in apps"
        :key="app.appId"
        :app="app"
        :highlighted="highlightedAppId === app.appId"
        :index="index"
      />
    </div>

    <footer class="home-app-gallery__footer">
      <div class="home-app-gallery__progress" aria-hidden="true">
        <span :style="{ width: `${scrollProgress * 100}%` }" />
        <PaperPlane :style="{ left: `${scrollProgress * 100}%` }" />
      </div>

      <div class="home-app-gallery__controls" role="group" aria-label="应用浏览控制">
        <span class="sr-only" aria-live="polite" data-testid="gallery-random-announcement">{{ randomAnnouncement }}</span>
        <AppButton
          data-testid="gallery-random-app"
          aria-label="手气不错，随机逛一朵云"
          title="手气不错，随机逛一朵云"
          icon="i-lucide-shuffle"
          class="home-app-gallery__random"
          size="lg"
          color="neutral"
          variant="outline"
          @click="pickRandomApp"
        >
          <span>手气不错</span>
        </AppButton>
        <AppButton
          aria-label="浏览前面的应用"
          icon="i-lucide-arrow-left"
          color="neutral"
          variant="outline"
          size="icon-lg"
          :disabled="arrivedLeft"
          @click="scrollApps(-1)"
        />
        <AppButton
          aria-label="浏览后面的应用"
          icon="i-lucide-arrow-right"
          color="neutral"
          variant="outline"
          size="icon-lg"
          :disabled="arrivedRight"
          @click="scrollApps(1)"
        />
      </div>
    </footer>
  </div>
</template>

<style scoped>
/* 账号入口与标题同排，滚动区域与操作栏各自占满下一行。 */
.home-app-gallery {
  display: contents;
}

.home-app-gallery__account {
  display: inline-flex;
  align-items: center;
  justify-self: end;
  gap: 0.75rem;
  max-width: 16rem;
  min-height: 2.75rem;
  border-radius: 0.75rem;
  color: var(--home-ink);
  outline-offset: 4px;
}

.home-app-gallery__cloud {
  width: 5rem;
  --ylf-cloud-face-opacity: 1;
  --ylf-cloud-face: #375983;
  filter: drop-shadow(0 4px 4px rgb(25 87 148 / 22%));
}

.home-app-gallery__account > span {
  min-width: 0;
  font-size: 0.875rem;
  color: var(--ui-text-muted);
}

.home-app-gallery__account strong {
  display: block;
  color: var(--home-ink);
  font-size: 1.125rem;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.home-app-gallery__account:hover strong {
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

.home-app-gallery__apps {
  --gap: clamp(1rem, 1.4vw, 1.375rem);
  position: relative;
  grid-column: 1 / -1;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: calc((100% - 3 * var(--gap)) / 4);
  gap: var(--gap);
  padding: 0.875rem 0 1.25rem;
  overflow-x: auto;
  overscroll-behavior-inline: contain;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
  outline-offset: 3px;
}

.home-app-gallery__apps::-webkit-scrollbar {
  display: none;
}

.home-app-gallery__footer {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.875rem;
}

.home-app-gallery__progress {
  position: relative;
  flex: 1;
  margin-inline: 1.625rem;
  height: 3px;
  background: repeating-linear-gradient(
    to right,
    color-mix(in srgb, var(--ylf-c-brand) 28%, transparent) 0 8px,
    transparent 8px 14px
  );
}

.home-app-gallery__progress span {
  display: block;
  height: 100%;
  background: var(--ylf-c-brand);
}

.home-app-gallery__progress svg {
  --plane-fold: #ffc950;
  --plane-shadow: #e9a431;
  --plane-wing: #fff5d6;
  position: absolute;
  top: 50%;
  width: 3.25rem;
  translate: -50% -50%;
  rotate: 7deg;
  filter: drop-shadow(-1px 2px 3px rgb(32 78 135 / 25%));
}

.home-app-gallery__controls {
  display: flex;
  gap: 0.625rem;
  align-items: center;
}

.home-app-gallery__controls :deep(button) {
  border: none;
  border-radius: 999px;
  color: var(--home-ink);
  background: color-mix(in srgb, var(--ylf-dopa-blue) 14%, var(--ui-bg));
}

.home-app-gallery__controls .home-app-gallery__random {
  padding-inline: 1.25rem;
  color: #153453;
  background: #ffe69b;
}

.home-app-gallery__controls :deep(button:enabled:hover) {
  box-shadow: inset 0 0 0 1.5px currentColor;
}

@media (max-width: 1023px) {
  .home-app-gallery__apps {
    grid-auto-columns: calc((100% - 2 * var(--gap)) / 3);
  }
}

@media (max-width: 767px) {
  .home-app-gallery__apps {
    grid-auto-columns: calc((100% - var(--gap)) / 2);
  }

  .home-app-gallery__cloud {
    width: 3.75rem;
  }

  .home-app-gallery__account {
    justify-self: start;
    max-width: 12rem;
    gap: 0.5rem;
  }

  .home-app-gallery__account strong {
    font-size: 1rem;
  }

  .home-app-gallery__progress {
    margin-inline: 1rem;
    height: 2px;
  }

  .home-app-gallery__progress svg {
    width: 2rem;
  }
}

@media (max-width: 565px) {
  .home-app-gallery__apps {
    grid-auto-columns: min(83%, 19rem);
  }

  .home-app-gallery__controls {
    gap: 0.375rem;
  }

  .home-app-gallery__controls .home-app-gallery__random {
    padding-inline: 0.875rem;
  }
}
</style>
