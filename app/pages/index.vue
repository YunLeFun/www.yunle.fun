<script setup lang="ts">
import { effectScope } from 'vue'
import { homePage as page } from '~/config/home'

const siteUrl = useRuntimeConfig().public.siteUrl.replace(/\/$/, '')
const title = page.seo.title || page.title
const description = page.seo.description
const account = useSsoAccountState('/')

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

onMounted(() => {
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
      class="ylf-home-hero relative z-10"
      :class="{ 'is-paused': !heroVisible }"
    >
      <AppContainer class="ylf-home-hero__inner pointer-events-none relative z-[6] pt-26 pb-40 text-white sm:pt-28 md:pb-36 lg:pt-32">
        <h1 class="ylf-display">
          云之彼端<span class="home-hero__comma">，</span>乐趣无限
        </h1>
        <p class="home-hero__intro mt-4 text-base/7 sm:mt-5 sm:text-lg/8">
          用<NuxtLink to="/apps/cook">云食册</NuxtLink>找菜谱，用<NuxtLink to="/apps/todo">云待办</NuxtLink>列清单。<br>
          想玩一局？约朋友来<NuxtLink to="/apps/play">云乐坊间</NuxtLink>。
        </p>
        <div class="home-hero__actions mt-7 flex items-center gap-4 sm:mt-8">
          <NuxtLink
            :to="page.hero.action.to"
            data-cloud-link
            class="home-ticket"
          >
            {{ page.hero.action.label }}
            <span class="home-ticket__stub" aria-hidden="true">
              <Icon name="i-lucide-arrow-right" class="size-[1.125rem]" />
            </span>
          </NuxtLink>
          <NuxtLink v-if="account.status === 'authenticated'" :to="account.to" class="inline-flex min-h-11 items-center text-sm hover:underline">
            个人中心
          </NuxtLink>
          <span v-else class="text-[0.8125rem] tracking-wide sm:text-sm">无需注册</span>
        </div>
      </AppContainer>
      <div ref="parallaxScene" class="ylf-home-hero__scene">
        <LazyHomeHeroSky :hydrate-on-interaction="['pointerdown', 'pointerenter', 'click', 'focusin', 'touchstart']" :paused="!heroVisible" />
        <LazyHomeHeroBalloons :hydrate-on-interaction="['pointerenter', 'focusin']" :balloons="page.hero.balloons" :paused="!heroVisible" />
      </div>
      <div class="ylf-home-hero__fade pointer-events-none absolute inset-x-0 bottom-0 z-[5]" aria-hidden="true" />
      <LazyHomeSkyPhaseDial hydrate-on-visible />
    </section>

    <div class="home-page__body">
      <HomeQuickApps />
      <LazyHomeAppShowcase :hydrate-on-visible="{ threshold: 0.35 }" />

      <LazyHomeJourney hydrate-on-visible :journey="page.journey" />

      <AppContainer class="pb-16 sm:pb-24">
        <LazyHomeCta hydrate-on-visible v-bind="page.cta" auth-aware />
      </AppContainer>
    </div>
  </div>
</template>

<style scoped>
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

.ylf-home-hero {
  /* 小数像素高度可能露出一条细缝，向下多盖 1px。 */
  margin-bottom: -1px;
}

.ylf-home-hero__scene {
  position: absolute;
  z-index: 0;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  contain: layout style;
}

.ylf-home-hero__fade {
  height: 5.75rem;
  background: linear-gradient(to bottom, transparent, var(--home-page-top));
}

/* 只加深文字后方的天空，保留右侧日月与云朵的亮度。 */
.ylf-home-hero::before {
  --shade: #083970;
  --extent: 66% 72% at 16% 48%;
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background:
    var(--home-nav-scrim, linear-gradient(transparent, transparent)),
    radial-gradient(
      ellipse var(--extent),
      color-mix(in srgb, var(--shade) 67%, transparent) 6%,
      color-mix(in srgb, var(--shade) 42%, transparent) 54%,
      transparent 88%
    );
}

.dark .ylf-home-hero::before {
  --shade: #0b1d3a;
}

.ylf-home-hero__inner {
  container-type: inline-size;
  text-shadow: 0 1px 5px rgb(4 30 63 / 22%);
}

.ylf-home-hero h1 {
  font-size: clamp(2.625rem, 4.3vw, 4rem);
  letter-spacing: 0.022em;
  line-height: 1.2;
}

.home-hero__comma {
  margin-inline: -0.19em -0.13em;
}

.home-hero__intro a,
.home-hero__actions a {
  pointer-events: auto;
  outline-offset: 4px;
}

.home-hero__intro a {
  text-decoration: underline;
  text-decoration-color: rgb(255 255 255 / 60%);
  text-underline-offset: 0.24em;
}

.home-hero__intro a:hover {
  text-decoration-color: currentColor;
}

.home-ticket {
  --stub: 3rem;
  position: relative;
  isolation: isolate;
  display: inline-flex;
  height: 3.125rem;
  align-items: center;
  gap: 1.25rem;
  padding-inline-start: 1.5rem;
  border-radius: 0.625rem;
  color: #153453;
  font-size: 1rem;
  font-weight: 600;
  letter-spacing: 0.025em;
  text-shadow: none;
}

/* 只裁底纸，保留完整的点击区域和焦点环。 */
.home-ticket::before {
  content: '';
  position: absolute;
  z-index: -1;
  inset: 0;
  border-radius: inherit;
  background: #ffde75;
  mask:
    radial-gradient(circle 4.5px at calc(100% - var(--stub)) top, transparent 92%, #000 108%) top / 100% 51% no-repeat,
    radial-gradient(circle 4.5px at calc(100% - var(--stub)) bottom, transparent 92%, #000 108%) bottom / 100% 51%
      no-repeat;
  transition: background-color 150ms ease;
}

.home-ticket:hover::before {
  background: #ffe795;
}

.home-ticket:active::before {
  background: #fbd05a;
}

.home-ticket:focus-visible {
  outline: 2px solid white;
}

.home-ticket__stub {
  display: grid;
  width: var(--stub);
  height: 68%;
  place-items: center;
  border-inline-start: 1px dashed rgb(21 52 83 / 40%);
}

@media (max-width: 767px) {
  .ylf-home-hero::before {
    --shade: #042854;
    --extent: 138% 54% at 26% 53%;
  }

  .ylf-home-hero h1 {
    font-size: clamp(1.75rem, 9vw, 2.75rem);
    font-size: clamp(1.75rem, 10.5cqi, 2.75rem);
  }

  .home-ticket {
    height: 3rem;
    font-size: 0.9375rem;
  }
}
</style>
