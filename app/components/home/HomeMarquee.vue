<script setup lang="ts">
import type { SsoExplorerApp } from '~/types/app-explorer'
import { appIcons } from '~/config/app-icons'

defineProps<{
  apps: SsoExplorerApp[]
}>()

const marqueeRoot = shallowRef<HTMLElement | null>(null)
const isVisible = useElementVisibility(marqueeRoot)
const loadRemoteIcons = shallowRef(false)

if (import.meta.client) {
  const stopScroll = useEventListener('scroll', () => {
    if (window.scrollY > 24) {
      loadRemoteIcons.value = true
      stopScroll()
    }
  }, { passive: true })
}
</script>

<template>
  <!-- 一条安静漂过的云路：应用名像远处的云一样缓缓经过。
       只做装饰，应用的可访问列表在下方画廊中。 -->
  <div ref="marqueeRoot" class="home-marquee" :class="{ 'is-paused': !isVisible }" aria-hidden="true">
    <p class="home-marquee__verse">
      云之彼端，总有新的应用在等你
    </p>
    <div class="home-marquee__stream">
      <div class="home-marquee__track">
        <template v-for="copy in 2" :key="copy">
          <span v-for="app in apps" :key="`${copy}-${app.appId}`" class="home-marquee__app">
            <span v-if="appIcons[app.appId]" class="home-marquee__icon home-marquee__icon--local">
              <img :src="appIcons[app.appId]" alt="" loading="lazy" decoding="async" fetchpriority="low" width="24" height="24">
            </span>
            <LazyAppsAppProductIcon v-else-if="loadRemoteIcons" :app="app" class="home-marquee__icon" />
            <span v-else class="home-marquee__icon home-marquee__icon--fallback">
              {{ app.fallbackMark }}
            </span>
            {{ app.name }}
            <span class="home-marquee__cloud" />
          </span>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.home-marquee {
  display: grid;
  gap: 0.9rem;
  margin-bottom: clamp(2rem, 5vw, 3.5rem);
  text-align: center;
  contain: layout style;
}

/* 应用名来自线上目录，站酷小薇的精简子集覆盖不到，统一用圆体标题字，避免同一行混排两种字体 */
.home-marquee__verse {
  color: var(--ui-text-muted);
  font-family: var(--ylf-font-heading);
  font-size: clamp(0.9rem, 1.4vw, 1.05rem);
  font-weight: 500;
  letter-spacing: 0.32em;
}

/* 两端渐隐，让文字像从天边飘进来、再飘出去。 */
.home-marquee__stream {
  overflow: hidden;
  padding-block: 0.4rem;
  mask-image: linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent);
}

.home-marquee__track {
  display: flex;
  width: max-content;
  animation: home-marquee 90s linear infinite;
}

.home-marquee__stream:hover .home-marquee__track,
.home-marquee.is-paused .home-marquee__track {
  animation-play-state: paused;
}

.home-marquee__app {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 0.55rem;
  padding-inline: 1.1rem;
  color: color-mix(in srgb, var(--ui-text) 72%, transparent);
  font-family: var(--ylf-font-heading);
  font-size: 0.975rem;
  font-weight: 500;
  white-space: nowrap;
  transition: color var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.home-marquee__app:hover {
  color: var(--ui-text-highlighted);
}

.home-marquee__icon {
  --app-icon-size: 1.5rem;
  font-size: 0.6rem;
  opacity: 0.9;
}

.home-marquee__icon--local,
.home-marquee__icon--fallback {
  position: relative;
  display: grid;
  width: 1.5rem;
  height: 1.5rem;
  flex: none;
  place-items: center;
  overflow: hidden;
  border-radius: 22%;
  background: var(--ylf-sso-cloud-top);
  box-shadow: 0 4px 10px -3px color-mix(in srgb, var(--ylf-shadow-color) 16%, transparent);
  color: var(--ylf-sso-ink);
  font-weight: 700;
}

.home-marquee__icon--local img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.home-marquee__cloud {
  display: inline-block;
  width: 1.1rem;
  height: 0.55rem;
  margin-left: 1.1rem;
  background-color: color-mix(in srgb, var(--ui-primary) 35%, transparent);
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 12'%3E%3Cpath d='M5 12a4 4 0 0 1-.6-7.95A5 5 0 0 1 13.6 2.6 3.6 3.6 0 0 1 19.4 5 3.5 3.5 0 0 1 19.5 12Z'/%3E%3C/svg%3E")
    center / contain no-repeat;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 12'%3E%3Cpath d='M5 12a4 4 0 0 1-.6-7.95A5 5 0 0 1 13.6 2.6 3.6 3.6 0 0 1 19.4 5 3.5 3.5 0 0 1 19.5 12Z'/%3E%3C/svg%3E")
    center / contain no-repeat;
}

@keyframes home-marquee {
  to {
    transform: translateX(-50%);
  }
}

@media (max-width: 767px) {
  .home-marquee__verse {
    letter-spacing: 0.18em;
  }

  .home-marquee__app {
    font-size: 0.95rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-marquee__track {
    animation: none;
  }
}
</style>
