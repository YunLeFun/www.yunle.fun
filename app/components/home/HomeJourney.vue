<script setup lang="ts">
import type { homePage } from '~/config/home'
import { vReveal } from '~/composables/useReveal'
import HomeJourneyArt from './HomeJourneyArt.vue'

const props = defineProps<{
  journey: typeof homePage.journey
}>()

const account = useSsoAccountState('/')
const steps = computed<{ title: string, description: string, to?: string }[]>(() => {
  const [browse, launch, signup] = props.journey.items
  const last = account.value.status === 'authenticated'
    ? { title: '管理账号', description: '在个人中心查看资料与已发布的应用。', to: account.value.to }
    : account.value.status === 'pending'
      ? { title: '使用统一账号', description: signup.description }
      : signup
  return [browse, launch, last]
})

const accents = ['var(--ylf-dopa-blue)', 'var(--ylf-dopa-orange)', 'var(--ylf-dopa-green)']
const artwork = ['browse', 'launch', 'account'] as const
</script>

<template>
  <section class="home-journey" aria-labelledby="home-journey-title">
    <AppContainer>
      <h2 id="home-journey-title" v-reveal class="ylf-headline">
        {{ account.status === 'authenticated' ? '继续探索' : journey.title }}
      </h2>
      <ol class="home-journey__steps">
        <li
          v-for="(item, index) in steps"
          :key="artwork[index]"
          v-reveal.popup="index * 130"
          :style="{ '--step-accent': accents[index] }"
        >
          <div class="home-journey__visual" aria-hidden="true">
            <span class="home-journey__index">0{{ index + 1 }}</span>
            <HomeJourneyArt :kind="artwork[index]!" />
          </div>
          <div class="home-journey__copy">
            <h3>
              <NuxtLink v-if="item.to" :to="item.to" :data-cloud-link="item.to === '/apps' ? '' : undefined">
                {{ item.title }}
                <Icon name="i-lucide-arrow-up-right" class="size-4" aria-hidden="true" />
              </NuxtLink>
              <template v-else>
                {{ item.title }}
              </template>
            </h3>
            <p>{{ item.description }}</p>
          </div>
        </li>
      </ol>
    </AppContainer>
  </section>
</template>

<style scoped>
.home-journey {
  margin-block: var(--home-gap);
  color: var(--home-ink);
}

.home-journey h2 {
  font-size: var(--home-heading);
}

.home-journey__steps {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1rem;
  margin-top: 1.75rem;
}

.home-journey__steps li {
  position: relative;
  display: grid;
  justify-items: center;
  align-content: start;
  text-align: center;
  gap: 0.875rem;
}

.home-journey__steps li:not(:last-child)::after {
  content: '';
  position: absolute;
  top: 4rem;
  left: calc(86% + 0.5rem);
  width: 28%;
  height: 3rem;
  border-top: 2px dashed color-mix(in srgb, var(--ylf-c-brand) 38%, transparent);
  border-radius: 50%;
  pointer-events: none;
}

.home-journey__visual {
  position: relative;
  display: grid;
  place-items: center;
}

.home-journey__index {
  position: absolute;
  z-index: 1;
  top: 0;
  left: -2.5rem;
  display: grid;
  place-items: center;
  width: 2.875rem;
  aspect-ratio: 1.25;
  border-radius: 55% 42% 52% 42%;
  rotate: -12deg;
  color: color-mix(in srgb, var(--step-accent) 55%, var(--ylf-c-text));
  background: color-mix(in srgb, var(--step-accent) 17%, var(--ui-bg));
  font-size: 1.25rem;
  font-style: italic;
  font-weight: 750;
}

.home-journey__copy h3 {
  font-size: clamp(1.0625rem, 1.5vw, 1.375rem);
  font-weight: 700;
}

.home-journey__copy a {
  display: inline-flex;
  gap: 0.25rem;
  align-items: center;
}

.home-journey__copy a::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 1.25rem;
}

.home-journey__copy a:focus-visible::after {
  outline: 2px solid var(--ylf-c-brand);
  outline-offset: 0.25rem;
}

.home-journey__copy p {
  margin-top: 0.5rem;
  font-size: 0.9375rem;
  color: var(--ui-text-muted);
  text-wrap: balance;
}

@media (prefers-reduced-motion: no-preference) {
  .home-journey__visual {
    transition: transform 360ms var(--ylf-ease-spring);
  }

  .home-journey__steps li:hover .home-journey__visual,
  .home-journey__steps li:focus-within .home-journey__visual {
    transform: translateY(-5px) rotate(-2deg);
  }

  .home-journey__steps li:has(a:active) .home-journey__visual {
    transform: scale(0.97);
  }
}

@media (max-width: 1023px) {
  .home-journey__visual {
    --journey-art-scale: 0.8;
    height: 7.25rem;
  }

  .home-journey__index {
    left: 0;
    font-size: 1rem;
    width: 2.25rem;
  }

  .home-journey__steps li:not(:last-child)::after {
    width: 16%;
    left: calc(92% + 0.5rem);
  }
}

@media (max-width: 767px) {
  .home-journey__steps {
    grid-template-columns: minmax(0, 1fr);
    gap: 1.25rem;
    margin-top: 1.25rem;
  }

  .home-journey__steps li {
    grid-template-columns: clamp(7rem, 33vw, 10rem) minmax(0, 1fr);
    text-align: start;
    align-items: center;
    justify-items: start;
  }

  .home-journey__steps li:not(:last-child)::after {
    display: none;
  }

  .home-journey__visual {
    --journey-art-scale: 0.55;
    width: 100%;
    height: 6.5rem;
    grid-template-columns: 100%;
    grid-template-rows: 100%;
  }

  .home-journey__index {
    top: -0.125rem;
    left: 0;
    width: 1.875rem;
    font-size: 0.875rem;
  }

  .home-journey__copy p {
    font-size: 0.875rem;
  }
}
</style>
