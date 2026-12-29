<script setup lang="ts">
import { defineAsyncComponent, shallowRef } from 'vue'
import { vReveal } from '~/composables/useReveal'
import { useSsoAccountState } from '~/composables/useSsoAccountState'
import { ssoExplorerApps } from '~/config/sso-explorer'

const loadGallery = () => import('~/components/home/HomeAppGallery.vue')

const HomeAppGallery = defineAsyncComponent({
  loader: loadGallery,
  suspensible: false,
})

const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
const accountState = useSsoAccountState('/')
const galleryHost = shallowRef<HTMLElement | null>(null)
const shouldRenderGallery = shallowRef(false)
let galleryPrefetched = false

function prefetchGallery() {
  if (galleryPrefetched || shouldRenderGallery.value)
    return
  galleryPrefetched = true
  void loadGallery().catch(() => {})
}

if (import.meta.client) {
  const stopScrollPrefetch = useEventListener('scroll', () => {
    if (window.scrollY > 80) {
      prefetchGallery()
      stopScrollPrefetch()
    }
  }, { passive: true })
}

const { stop: stopObservingGallery } = useIntersectionObserver(
  galleryHost,
  ([entry]) => {
    if (!entry?.isIntersecting)
      return

    shouldRenderGallery.value = true
    stopObservingGallery()
  },
  { rootMargin: '0px 0px -20% 0px' },
)
</script>

<template>
  <section id="home-apps" class="home-app-showcase" tabindex="-1" aria-labelledby="home-app-showcase-title">
    <AppContainer>
      <div ref="galleryHost" v-reveal class="home-app-showcase__map">
        <header>
          <h2 id="home-app-showcase-title" class="ylf-headline">
            一个账号，连接每一朵云
          </h2>
          <p>{{ ssoExplorerApps.length }} 个应用，使用同一个云乐坊账号</p>
        </header>
        <HomeAppGallery
          v-if="shouldRenderGallery"
          :apps="ssoExplorerApps"
          :account="accountState"
          :reduced-motion="prefersReducedMotion"
        />
        <div
          v-else
          class="home-app-showcase__map-placeholder ylf-shimmer"
          data-testid="sso-map-placeholder"
          aria-hidden="true"
        >
          <Icon name="i-lucide-cloud-sun" />
        </div>
      </div>
    </AppContainer>
  </section>
</template>

<style scoped>
.home-app-showcase {
  margin-top: var(--home-gap);
  scroll-margin-top: 6rem;
}

.home-app-showcase:focus:not(:focus-visible) {
  outline: none;
}

.home-app-showcase__map {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.875rem;
}

.home-app-showcase__map h2 {
  color: var(--home-ink);
  font-size: var(--home-heading);
}

.home-app-showcase__map p {
  margin-top: 0.5rem;
  color: var(--ui-text-muted);
  font-size: clamp(0.875rem, 1.25vw, 1.0625rem);
}

.home-app-showcase__map-placeholder {
  grid-column: 1 / -1;
  display: grid;
  min-height: 26rem;
  place-items: center;
  overflow: hidden;
  border-radius: var(--ylf-radius-stage);
  color: var(--ui-primary);
}

.home-app-showcase__map-placeholder svg {
  width: 3rem;
  height: 3rem;
}

@media (max-width: 639px) {
  .home-app-showcase__map {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
  }
}
</style>
