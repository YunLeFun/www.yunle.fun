<script setup lang="ts">
import type { SkyPhase } from '~/utils/skyGreeting'
import { CheckIcon, ChevronDownIcon, ClockIcon, MoonStarIcon, SunIcon, SunriseIcon, SunsetIcon } from '@lucide/vue'
import { SKY_PHASE_OPTIONS, useSkyPhase } from '~/composables/useSkyPhase'

const mounted = useMounted()
const { activePhase, isManual, setPhase } = useSkyPhase()
const phaseIcons: Record<SkyPhase, typeof SunIcon> = {
  dawn: SunriseIcon,
  day: SunIcon,
  golden: SunsetIcon,
  night: MoonStarIcon,
}
const options = [{ value: null, label: '自动' }, ...SKY_PHASE_OPTIONS]
const current = computed(() => mounted.value ? SKY_PHASE_OPTIONS.find(option => option.value === activePhase.value) : undefined)
const selected = computed(() => mounted.value && isManual.value ? activePhase.value : null)

function choosePhase(value: SkyPhase | null, select: () => void) {
  setPhase(value)
  select()
}
</script>

<template>
  <div class="home-sky-dial absolute right-1 bottom-2 z-[7] sm:right-6 sm:bottom-5">
    <AppDisclosure :label="current ? `切换天空时辰，当前${current.label}` : '切换天空时辰'" align="end" side="top">
      <template #trigger>
        <component :is="current ? phaseIcons[current.value] : ClockIcon" class="size-[1.125rem]" aria-hidden="true" />
        <span class="text-[0.8125rem]">{{ current?.label ?? '自动' }}</span>
        <ChevronDownIcon class="size-3.5 group-open:rotate-180" aria-hidden="true" />
      </template>
      <template #default="{ select }">
        <div role="group" aria-label="切换天空时辰">
          <button
            v-for="option in options"
            :key="option.value ?? 'auto'"
            type="button"
            class="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-3 text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:bg-[var(--ylf-c-brand-soft)] aria-pressed:text-primary"
            :data-phase="option.value ?? 'auto'"
            :data-current="mounted && !isManual && activePhase === option.value ? '' : undefined"
            :aria-pressed="mounted && selected === option.value"
            :title="!option.value ? '跟随当地时间自动变化天色' : selected === option.value ? '再次点击恢复自动' : undefined"
            @click="choosePhase(option.value, select)"
          >
            <component :is="option.value ? phaseIcons[option.value] : ClockIcon" class="size-4" aria-hidden="true" />
            {{ option.label }}
            <CheckIcon v-if="mounted && selected === option.value" class="ml-auto size-4" aria-hidden="true" />
          </button>
        </div>
      </template>
    </AppDisclosure>
  </div>
</template>

<style scoped>
.home-sky-dial :deep(summary) {
  color: var(--ui-text-highlighted);
}
</style>
