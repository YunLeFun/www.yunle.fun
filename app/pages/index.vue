<script setup lang="ts">
import { effectScope } from 'vue'
import { homePage as page } from '~/config/home'

const siteUrl = useRuntimeConfig().public.siteUrl.replace(/\/$/, '')
const title = page.seo.title || page.title
const description = page.seo.description
// 首页只消费页头恢复后的轻量共享状态，不直接导入完整认证实现。
// 匿名访客因此无需为首屏下载认证逻辑；已有会话仍会由 HeaderAuthArea 恢复并更新这里。
const authReady = useState<boolean>('auth_ready', () => false)
const user = useState<{ id?: string } | null>('auth_user', () => null)
const authStatus = computed<'pending' | 'authenticated' | 'guest'>(() =>
  !authReady.value ? 'pending' : user.value ? 'authenticated' : 'guest',
)

useSeoMeta({
  titleTemplate: '',
  title,
  ogType: 'website',
  ogTitle: title,
  description,
  ogDescription: description,
})

useHead({
  script: [{
    type: 'application/ld+json',
    textContent: JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      'name': '云乐坊',
      'alternateName': 'YunLeFun',
      'url': `${siteUrl}/`,
      'description': description,
      'inLanguage': 'zh-CN',
    }),
  }],
  link: [{ rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/zcool-xiaowei-display.woff2', crossorigin: '' }],
})

const hero = shallowRef<HTMLElement | null>(null)
const parallaxScene = shallowRef<HTMLElement | null>(null)
const heroVisible = shallowRef(true)

let parallaxScope: ReturnType<typeof effectScope> | undefined
let heroObserver: IntersectionObserver | undefined
let stopHeroWake: (() => void) | undefined
let disposed = false

function activateHeroMotion() {
  if (disposed || parallaxScope)
    return
  stopHeroWake?.()
  stopHeroWake = undefined

  if (hero.value && typeof IntersectionObserver !== 'undefined') {
    heroObserver = new IntersectionObserver(([entry]) => {
      if (entry)
        heroVisible.value = entry.isIntersecting
    })
    heroObserver.observe(hero.value)
  }

  void import('~/composables/useSkyParallax').then(({ useSkyParallax }) => {
    if (disposed)
      return
    parallaxScope = effectScope()
    parallaxScope.run(() => useSkyParallax(hero, parallaxScene))
  })
}

function scrollToApps() {
  const target = document.getElementById('home-apps')
  if (!target)
    return
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' })
  target.focus({ preventScroll: true })
}

const clientMounted = shallowRef(false)
const renderedAuthStatus = computed(() => clientMounted.value ? authStatus.value : 'pending')

const profileAction = {
  label: '个人中心',
  icon: 'i-lucide-circle-user-round',
  to: '/profile',
}
const accountAction = computed(() => {
  if (renderedAuthStatus.value === 'authenticated')
    return profileAction
  if (renderedAuthStatus.value === 'guest')
    return page.hero.links[1]
  return null
})

onMounted(() => {
  if (authReady.value) {
    clientMounted.value = true
  }
  else {
    const stop = watch(authReady, (ready) => {
      if (!ready)
        return
      clientMounted.value = true
      stop()
    })
  }

  if (window.scrollY > 0) {
    activateHeroMotion()
  }
  else {
    const onWake = () => activateHeroMotion()
    window.addEventListener('scroll', onWake, { once: true, passive: true })
    window.addEventListener('pointermove', onWake, { once: true, passive: true })
    stopHeroWake = () => {
      window.removeEventListener('scroll', onWake)
      window.removeEventListener('pointermove', onWake)
    }
  }
})

onBeforeUnmount(() => {
  disposed = true
  stopHeroWake?.()
  heroObserver?.disconnect()
  parallaxScope?.stop()
})
</script>

<template>
  <div class="home-page">
    <section
      ref="hero"
      class="ylf-home-hero relative isolate overflow-hidden"
      :class="{ 'is-paused': !heroVisible }"
    >
      <AppContainer class="ylf-home-hero__inner pointer-events-none relative z-[6] pt-20 pb-24 sm:py-28 lg:py-32">
        <div class="max-w-2xl">
          <span class="ylf-glass ylf-hero-shadow home-hero__badge inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-white">
            <Icon name="i-lucide-cloud-sun" class="size-4" aria-hidden="true" />
            {{ page.headline }}
          </span>
          <h1 class="ylf-display ylf-hero-shadow mt-5 text-white">
            <span>云之彼端，</span>
            <span class="ylf-home-hero__accent">
              <span class="ylf-gradient-text home-hero__accent-char">乐</span>
              <span class="ylf-gradient-text home-hero__accent-char">趣</span>
            </span>
            <span>无限</span>
          </h1>
          <p class="ylf-hero-shadow mt-5 max-w-xl text-base/relaxed text-white/90 sm:text-lg/relaxed">
            <template v-for="example in page.hero.examples" :key="example.to">
              {{ example.prefix }}<NuxtLink :to="example.to" class="pointer-events-auto underline decoration-white/50 underline-offset-4 hover:decoration-white">{{ example.name }}</NuxtLink>{{ example.suffix }}
            </template>
          </p>
          <div class="home-hero__actions pointer-events-auto mt-7 flex flex-wrap items-center gap-2.5 sm:mt-8">
            <NuxtLink
              :to="page.hero.links[0]?.to"
              data-cloud-link
              data-slot="button"
              data-variant="hero"
              data-size="xl"
              class="ylf-hero-btn inline-flex h-14 shrink-0 items-center justify-center gap-2.5 rounded-[var(--ylf-radius)] border border-transparent bg-clip-padding px-7 text-base font-semibold whitespace-nowrap transition-all duration-150 outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 has-data-[icon=inline-end]:pr-6 has-data-[icon=inline-start]:pl-6 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-5"
            >
              <Icon v-if="page.hero.links[0]?.icon && !page.hero.links[0]?.trailing" :name="page.hero.links[0].icon" data-icon="inline-start" aria-hidden="true" />
              {{ page.hero.links[0]?.label }}
              <Icon v-if="page.hero.links[0]?.trailing && page.hero.links[0]?.icon" :name="page.hero.links[0].icon" data-icon="inline-end" aria-hidden="true" />
            </NuxtLink>
            <NuxtLink
              v-if="accountAction"
              :to="accountAction.to"
              data-slot="button"
              data-variant="outline"
              data-size="xl"
              class="ylf-glass-btn inline-flex h-14 shrink-0 items-center justify-center gap-2.5 rounded-[var(--ylf-radius)] border border-input bg-background bg-clip-padding px-7 text-base font-medium whitespace-nowrap transition-all duration-150 outline-none select-none hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 active:translate-y-px has-data-[icon=inline-end]:pr-6 has-data-[icon=inline-start]:pl-6 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-5"
            >
              <Icon v-if="accountAction.icon" :name="accountAction.icon" data-icon="inline-start" aria-hidden="true" />
              {{ accountAction.label }}
            </NuxtLink>
          </div>
          <LazyHomeHeroAppsStrip :hydrate-on-interaction="['pointerdown', 'click', 'focusin', 'touchstart']" class="pointer-events-auto" :apps="page.hero.balloons" @explore="scrollToApps" />
        </div>
      </AppContainer>
      <div ref="parallaxScene" class="ylf-home-hero__scene">
        <LazyHomeHeroSky :hydrate-on-interaction="['pointerdown', 'pointerenter', 'click', 'focusin', 'touchstart']" :paused="!heroVisible" />
        <LazyHomeHeroBalloons :hydrate-on-interaction="['pointerenter', 'focusin']" :balloons="page.hero.balloons" :paused="!heroVisible" />
      </div>
      <div class="ylf-home-hero__fade pointer-events-none absolute inset-x-0 bottom-0 z-[5]" aria-hidden="true" />
      <LazyHomeSkyPhaseDial :hydrate-on-interaction="['pointerdown', 'pointerenter', 'click', 'focusin', 'touchstart']" />
    </section>

    <div class="home-page__body">
      <LazyHomeAppShowcase :hydrate-on-visible="{ threshold: 0.35 }" />

      <LazyHomeJourney hydrate-on-visible :journey="page.journey" />

      <AppContainer class="pb-16 sm:pb-24">
        <LazyHomeCta hydrate-on-visible v-bind="page.cta" auth-aware />
      </AppContainer>
    </div>
  </div>
</template>

<style scoped>
.ylf-home-hero__accent {
  position: relative;
  display: inline-block;
  /* Transparent gradient glyphs also expose an inherited text shadow. */
  text-shadow: none;
}

.home-hero__accent-char {
  display: inline-block;
  background-image: linear-gradient(115deg, var(--ylf-atmo-accent-from), var(--ylf-atmo-accent-to));
  text-shadow: none;
  cursor: default;
}

.home-hero__actions {
  min-height: 3.5rem;
}

.home-hero__badge {
  animation: home-rise 900ms var(--ylf-ease-spring) backwards;
}

/* 首屏天空不在页面边缘戛然而止：hero 先淡入与天色相接的余晖，
   正文区从同一颜色开始，再慢慢回到页面底色。 */
.home-page {
  --home-page-top: var(--ylf-atmo-page-bleed);
}

.home-page__body {
  background: linear-gradient(to bottom, var(--home-page-top) 0, var(--ui-bg) 30rem) no-repeat;
}

.dark .home-page__body {
  background:
    radial-gradient(1px 1px at 12% 4rem, rgb(255 240 225 / 55%), transparent),
    radial-gradient(1px 1px at 28% 14rem, rgb(255 240 225 / 35%), transparent),
    radial-gradient(1.5px 1.5px at 47% 2rem, rgb(255 240 225 / 45%), transparent),
    radial-gradient(1px 1px at 66% 10rem, rgb(255 240 225 / 40%), transparent),
    radial-gradient(1.5px 1.5px at 83% 5rem, rgb(255 240 225 / 50%), transparent),
    radial-gradient(1px 1px at 93% 18rem, rgb(255 240 225 / 30%), transparent),
    linear-gradient(
      to bottom,
      var(--home-page-top) 0,
      color-mix(in srgb, var(--cloud-sky-top) 18%, var(--ui-bg)) 14rem,
      var(--ui-bg) 40rem
    );
  background-repeat: no-repeat;
}

@media (max-width: 639px) {
  .ylf-home-hero__inner {
    padding-bottom: 6.25rem;
  }

  .home-hero__actions :is(.ylf-hero-btn, .ylf-glass-btn) {
    height: 3rem;
    padding-inline: 1.25rem;
    font-size: 0.9375rem;
  }
}

.ylf-home-hero {
  /* 小数像素高度可能露出一条细缝，向下多盖 1px。 */
  margin-bottom: -1px;
}

.ylf-home-hero__scene {
  position: absolute;
  z-index: 0;
  inset: 0;
  pointer-events: none;
  contain: layout style;
}

.ylf-home-hero__fade {
  height: 9rem;
  background: linear-gradient(to bottom, transparent, var(--home-page-top));
}

@keyframes home-rise {
  from {
    opacity: 0;
    transform: translateY(18px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-hero__badge {
    animation: none !important;
  }
}
</style>
