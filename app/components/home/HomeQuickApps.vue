<script setup lang="ts">
import { appIcons } from '~/config/app-icons'
import { homePage } from '~/config/home'
</script>

<template>
  <AppContainer>
    <section class="quick-apps" aria-labelledby="quick-apps-title">
      <header class="mb-5 flex items-center justify-between gap-2 sm:mb-8">
        <h2 id="quick-apps-title" class="ylf-headline">
          今天想做点什么？
          <svg viewBox="0 0 144 20" fill="none" aria-hidden="true">
            <path d="M3 17Q27 10 52 8L42 14Q90 1 140 8M172 -46 178 -56M181 -37 192 -41" stroke="#ffc643" stroke-linecap="round" stroke-width="3" />
          </svg>
        </h2>
        <NuxtLink
          :to="homePage.hero.action.to"
          data-cloud-link
          class="inline-flex min-h-11 shrink-0 items-center gap-1 text-[0.8125rem] font-semibold underline-offset-4 hover:underline sm:gap-2 sm:text-sm"
        >
          全部应用
          <Icon name="i-lucide-arrow-up-right" class="size-4" aria-hidden="true" />
        </NuxtLink>
      </header>
      <ul class="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        <li v-for="app in homePage.quickApps" :key="app.appId">
          <a :href="app.href" target="_blank" rel="noopener noreferrer" class="quick-apps__envelope">
            <span class="quick-apps__letter" aria-hidden="true" />
            <img :src="appIcons[app.appId]" alt="" width="52" height="52" decoding="async">
            <span class="quick-apps__copy">
              <strong>{{ app.name }}</strong>
              <span>{{ app.task }}</span>
              <span class="sr-only">，在新标签页打开</span>
            </span>
            <Icon name="i-lucide-arrow-right" class="ml-auto size-4 shrink-0" aria-hidden="true" />
          </a>
        </li>
      </ul>
    </section>
  </AppContainer>
</template>

<style scoped>
.quick-apps {
  padding-top: 1rem;
  color: var(--home-ink);
}

.quick-apps h2 {
  position: relative;
  font-size: clamp(1.19rem, 5.6vw, var(--home-heading));
}

.quick-apps h2 svg {
  position: absolute;
  bottom: -0.22em;
  right: 0.6em;
  width: 42%;
  overflow: visible;
}

.quick-apps li:nth-child(1) {
  --tint: #ffcf63;
}

.quick-apps li:nth-child(2) {
  --tint: #fbadba;
}

.quick-apps li:nth-child(3) {
  --tint: #85c2fa;
}

.quick-apps li:nth-child(4) {
  --tint: #8ad3ad;
}

.quick-apps__envelope {
  --paper: color-mix(in srgb, var(--tint) 10%, var(--ui-bg));
  --lining: color-mix(in srgb, var(--tint) 55%, var(--ui-bg));
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  height: 100%;
  min-height: 7.5rem;
  gap: clamp(0.625rem, 0.9vw, 1rem);
  padding: 2.375rem 1rem 1rem;
  border-radius: 1.125rem;
  outline-offset: 4px;
  background: linear-gradient(var(--lining), var(--paper) 65%);
  box-shadow:
    inset 0 1px 0 var(--ylf-paper-rim),
    0 2px 3px rgb(34 74 106 / 9%),
    0 8px 14px -7px rgb(30 78 120 / 22%);
}

.quick-apps__letter {
  position: absolute;
  z-index: -2;
  inset: 0.75rem 9% 0.75rem;
  background: linear-gradient(var(--paper), var(--lining) 18%);
  border-radius: 0.5rem;
  box-shadow: 0 -1px 4px color-mix(in srgb, var(--tint) 25%, transparent);
  opacity: 0;
}

/* 左右折角和正面共用同一张纸，图标、文字和焦点环都在裁切区外。 */
.quick-apps__envelope::before,
.quick-apps__envelope::after {
  position: absolute;
  z-index: -1;
  content: '';
  inset: 0;
  border-radius: inherit;
  clip-path: polygon(0 0, 50% 29%, 100% 0, 100% 100%, 0 100%);
  background:
    var(--ylf-paper-grain) 0 0 / 64px 64px,
    linear-gradient(115deg, var(--paper), color-mix(in srgb, var(--tint) 25%, var(--paper)));
  box-shadow: inset 0 0 0 1px var(--ylf-paper-ui-rim);
}

.quick-apps__envelope::after {
  clip-path: polygon(0 0, 50% 53%, 100% 0, 100% 100%, 0 100%);
  background:
    var(--ylf-paper-grain) 0 0 / 64px 64px,
    var(--paper);
}

.quick-apps img {
  width: clamp(2.75rem, 3.8vw, 3.375rem);
  flex: none;
  border-radius: 24%;
  box-shadow: 0 4px 7px -3px rgb(43 70 94 / 28%);
}

.quick-apps__copy strong {
  display: block;
  margin-bottom: 0.2rem;
  font-size: clamp(1.0625rem, 1.4vw, 1.25rem);
}

.quick-apps__copy {
  font-size: clamp(0.75rem, 1vw, 0.875rem);
  line-height: 1.5;
}

@media (max-width: 639px) {
  .quick-apps__envelope {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.375rem;
    padding: 1.625rem 0.875rem 0.875rem;
    border-radius: 0.875rem;
  }

  .quick-apps img {
    width: 2.25rem;
  }

  .quick-apps__copy {
    grid-row: 2;
    grid-column: 1 / -1;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .quick-apps__envelope,
  .quick-apps__letter {
    transition:
      transform 320ms var(--ylf-ease-spring),
      opacity 170ms;
  }

  .quick-apps__envelope:is(:hover, :focus-visible) {
    transform: translateY(-3px);
  }

  .quick-apps__envelope:is(:hover, :focus-visible) .quick-apps__letter {
    opacity: 1;
    transform: translateY(-1rem) rotate(-3deg);
  }

  .quick-apps__envelope:active {
    transform: translateY(1px);
  }
}
</style>
