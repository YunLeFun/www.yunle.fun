<script setup lang="ts">
import type { SkyPhase } from '~/utils/skyGreeting'
import { ClockIcon, MoonStarIcon, SunIcon, SunriseIcon, SunsetIcon } from '@lucide/vue'
import { SKY_PHASE_OPTIONS, useSkyPhase } from '~/composables/useSkyPhase'

const mounted = useMounted()
const { activePhase, isManual, setPhase } = useSkyPhase()

const phaseIcons: Record<SkyPhase, typeof SunIcon> = {
  dawn: SunriseIcon,
  day: SunIcon,
  golden: SunsetIcon,
  night: MoonStarIcon,
}
</script>

<template>
  <div class="home-sky-dial" role="group" aria-label="切换天空时辰">
    <button
      type="button"
      class="home-sky-dial__btn"
      data-phase="auto"
      :data-active="mounted && !isManual ? '' : undefined"
      :aria-pressed="mounted ? !isManual : false"
      title="跟随当地时间自动变化天色"
      @click="setPhase(null)"
    >
      <ClockIcon aria-hidden="true" />
      <span class="home-sky-dial__label">自动</span>
    </button>

    <button
      v-for="option in SKY_PHASE_OPTIONS"
      :key="option.value"
      type="button"
      class="home-sky-dial__btn"
      :data-phase="option.value"
      :data-active="mounted && isManual && activePhase === option.value ? '' : undefined"
      :data-current="mounted && !isManual && activePhase === option.value ? '' : undefined"
      :aria-pressed="mounted ? isManual && activePhase === option.value : false"
      :title="mounted && isManual && activePhase === option.value ? `${option.label}（已固定，再次点击恢复自动）` : `预览${option.label}天色`"
      @click="setPhase(option.value)"
    >
      <component :is="phaseIcons[option.value]" aria-hidden="true" />
      <span class="home-sky-dial__label">{{ option.label }}</span>
    </button>
  </div>
</template>

<style scoped>
.home-sky-dial {
  position: absolute;
  z-index: 6;
  right: 1rem;
  bottom: 1rem;
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  padding: 0.25rem;
  border: 1px solid var(--ylf-liquid-border);
  border-radius: 999px;
  background-color: var(--ylf-liquid-bg);
  background-image: var(--ylf-liquid-sheen);
  box-shadow: var(--ylf-liquid-shadow);
  backdrop-filter: var(--ylf-liquid-blur);
  -webkit-backdrop-filter: var(--ylf-liquid-blur);
  pointer-events: auto;
}

@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .home-sky-dial {
    background-color: var(--ylf-c-bg);
  }
}

.home-sky-dial__btn {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  min-height: 2rem;
  padding: 0.3rem 0.55rem;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--ylf-c-text);
  font-size: 0.75rem;
  font-weight: 500;
  opacity: 0.78;
  transition:
    background-color var(--ylf-duration-fast) var(--ylf-ease-standard),
    color var(--ylf-duration-fast) var(--ylf-ease-standard),
    opacity var(--ylf-duration-fast) var(--ylf-ease-standard);
  -webkit-tap-highlight-color: transparent;
}

.home-sky-dial__btn :deep(svg) {
  width: 0.875rem;
  height: 0.875rem;
  flex: none;
}

.home-sky-dial__btn:hover {
  background: color-mix(in srgb, var(--ui-primary) 12%, transparent);
  opacity: 1;
}

.home-sky-dial__btn[data-current] {
  color: var(--ui-primary);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ui-primary) 38%, transparent);
  font-weight: 600;
  opacity: 1;
}

.home-sky-dial__btn[data-current]:hover {
  background: color-mix(in srgb, var(--ui-primary) 8%, transparent);
  color: var(--ylf-c-brand-hover);
}

.home-sky-dial__btn[data-active] {
  background: var(--ui-primary);
  color: var(--ylf-c-text-on-accent);
  font-weight: 650;
  opacity: 1;
  box-shadow:
    inset 0 1px 0 0 rgb(255 255 255 / 26%),
    0 2px 8px -2px color-mix(in srgb, var(--ui-primary) 45%, transparent);
}

.home-sky-dial__btn:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
  opacity: 1;
}

@media (max-width: 639px) {
  .home-sky-dial__label {
    display: none;
  }

  .home-sky-dial__btn {
    min-width: 2rem;
    justify-content: center;
    padding-inline: 0.45rem;
  }
}

@media (min-width: 1024px) {
  .home-sky-dial {
    right: 2rem;
    bottom: 1.75rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-sky-dial__btn {
    transition: none;
  }
}
</style>
