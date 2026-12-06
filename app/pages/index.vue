<script setup lang="ts">
import { effectScope } from 'vue'
import { homePage as page } from '~/config/home'

const title = page.seo.title || page.title
const description = page.seo.description || page.description
// 首页只消费页头恢复后的轻量共享状态，不直接导入 CloudBase 认证实现。
// 匿名访客因此无需为首屏下载认证 SDK；已有会话仍会由 HeaderAuthArea 恢复并更新这里。
const authReady = useState<boolean>('auth_ready', () => false)
const user = useState<{ id?: string } | null>('auth_user', () => null)
const authStatus = computed<'pending' | 'authenticated' | 'guest'>(() =>
  !authReady.value ? 'pending' : user.value ? 'authenticated' : 'guest',
)

useSeoMeta({
  titleTemplate: '',
  title,
  ogTitle: title,
  description,
  ogDescription: description,
})

useHead({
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
    <div class="home-progress" aria-hidden="true" />

    <section
      ref="hero"
      class="ylf-home-hero relative isolate overflow-hidden"
      :class="{ 'is-paused': !heroVisible }"
    >
      <AppContainer class="ylf-home-hero__inner pointer-events-none relative z-[6] pt-20 pb-24 sm:py-28 lg:py-32">
        <div class="max-w-2xl">
          <span class="ylf-glass ylf-hero-shadow home-hero__badge inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-white">
            <span class="home-hero__pulse" aria-hidden="true" />
            <Icon name="i-lucide-cloud-sun" class="size-4" aria-hidden="true" />
            {{ page.headline }}
          </span>
          <h1 class="ylf-display ylf-hero-shadow mt-5 text-white">
            <span>云之彼端，</span>
            <span class="ylf-home-hero__accent pointer-events-auto">
              <span class="ylf-gradient-text home-hero__accent-char">乐</span>
              <span class="ylf-gradient-text home-hero__accent-char">趣</span>
            </span>
            <span>无限</span>
          </h1>
          <p class="ylf-hero-shadow mt-5 max-w-xl text-base/relaxed text-white/90 sm:text-lg/relaxed">
            {{ page.description }}
          </p>
          <div class="home-hero__actions pointer-events-auto mt-7 flex flex-wrap items-center gap-2.5 sm:mt-8">
            <NuxtLink
              :to="page.hero.links[0]?.to"
              data-cloud-link
              data-slot="button"
              data-variant="hero"
              data-size="xl"
              class="ylf-hero-btn inline-flex h-14 shrink-0 items-center justify-center gap-2.5 rounded-[var(--ylf-radius)] border border-transparent bg-clip-padding px-7 text-base font-semibold whitespace-nowrap transition-all duration-150 outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 active:translate-y-px has-data-[icon=inline-end]:pr-6 has-data-[icon=inline-start]:pl-6 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-5"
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
      <a href="#home-apps" class="home-hero__scroll" aria-label="向下浏览应用" @click.prevent="scrollToApps">
        <span aria-hidden="true" />
      </a>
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
/* 顶部六色进度条：随页面滚动展开，只在支持滚动驱动动画的浏览器中出现。 */
.home-progress {
  display: none;
}

@supports (animation-timeline: scroll()) {
  .home-progress {
    position: fixed;
    z-index: 60;
    top: 0;
    left: 0;
    display: block;
    width: 100%;
    height: 3px;
    background: linear-gradient(90deg, var(--ylf-spectrum-stops));
    transform-origin: 0 50%;
    animation: home-progress linear both;
    animation-timeline: scroll(root);
  }
}

@keyframes home-progress {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}

.ylf-home-hero__accent {
  position: relative;
  display: inline-block;
  /* Transparent gradient glyphs also expose an inherited text shadow. */
  text-shadow: none;
}

/* 「乐趣」下方的六色彩虹从左向右展开。 */
.ylf-home-hero__accent::after {
  content: '';
  position: absolute;
  right: 0.06em;
  bottom: -0.02em;
  left: 0.06em;
  height: 0.12em;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--ylf-spectrum-stops));
  transform-origin: 0 50%;
  animation: home-underline 900ms var(--ylf-ease-spring) 250ms backwards;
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

@media (hover: hover) and (pointer: fine) {
  .home-hero__accent-char:hover {
    animation: home-char-jelly 700ms var(--ylf-ease-standard);
  }
}

.home-hero__badge {
  animation: home-rise 900ms var(--ylf-ease-spring) backwards;
}

.home-hero__pulse {
  position: relative;
  width: 0.45rem;
  height: 0.45rem;
  border-radius: 50%;
  background: var(--ylf-palette-green);
}

.home-hero__pulse::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: inherit;
  animation: home-pulse 2s ease-out infinite;
}

.home-hero__scroll {
  position: absolute;
  z-index: 6;
  bottom: 1.75rem;
  left: 50%;
  display: none;
  width: 1.6rem;
  height: 2.5rem;
  margin-left: -0.8rem;
  border: 2px solid color-mix(in srgb, var(--ui-text-muted) 55%, transparent);
  border-radius: 999px;
  transition: border-color var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.home-hero__scroll span {
  position: absolute;
  top: 0.45rem;
  left: 50%;
  width: 0.25rem;
  height: 0.5rem;
  margin-left: -0.125rem;
  border-radius: 999px;
  background: var(--ui-primary);
  animation: home-scroll-cue 1.8s var(--ylf-ease-standard) infinite;
}

.home-hero__scroll:hover {
  border-color: var(--ui-primary);
}

@media (min-width: 1024px) {
  .home-hero__scroll {
    display: block;
  }
}

/* 首屏天空不在页面边缘戛然而止：hero 先淡入与天色相接的余晖，
   正文区从同一颜色开始，再慢慢回到页面底色。 */
.home-page {
  --home-page-top: var(--ylf-atmo-page-bleed);
}

.ylf-home-hero.is-paused .home-hero__pulse::after,
.ylf-home-hero.is-paused .home-hero__scroll span {
  animation-play-state: paused;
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
    linear-gradient(to bottom, var(--home-page-top) 0, #151a33 14rem, var(--ui-bg) 40rem);
  background-repeat: no-repeat;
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

@keyframes home-char-jelly {
  20% {
    transform: scale(1.25, 0.8) translateY(0.06em);
  }
  45% {
    transform: scale(0.85, 1.2) translateY(-0.2em) rotate(-6deg);
  }
  70% {
    transform: scale(1.06, 0.95) rotate(3deg);
  }
}

@keyframes home-underline {
  from {
    transform: scaleX(0);
  }
}

@keyframes home-rise {
  from {
    opacity: 0;
    transform: translateY(18px);
  }
}

@keyframes home-pulse {
  from {
    opacity: 0.7;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(3);
  }
}

@keyframes home-scroll-cue {
  0% {
    opacity: 0;
    transform: translateY(-2px);
  }
  30% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translateY(12px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-progress,
  .ylf-home-hero__accent::after,
  .home-hero__accent-char,
  .home-hero__badge,
  .home-hero__pulse::after,
  .home-hero__scroll span {
    animation: none !important;
  }

  .home-progress {
    display: none;
  }
}
</style>
