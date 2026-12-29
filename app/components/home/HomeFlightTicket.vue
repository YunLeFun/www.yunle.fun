<script setup lang="ts">
import { ArrowUpRightIcon, DicesIcon } from '@lucide/vue'
import { ssoExplorerApps } from '~/config/sso-explorer'
import HomeDestinationArt from './HomeDestinationArt.vue'

const open = defineModel<boolean>('open', { required: true })
const index = shallowRef(-1)
const destination = computed(() => ssoExplorerApps[index.value])
let remaining: number[] = []

// 每轮都能到达全部应用，跨轮也避开刚刚到过的那一站。
function draw() {
  if (!remaining.length)
    remaining = ssoExplorerApps.map((_, i) => i)
  const pool = remaining.length > 1 ? remaining.filter(i => i !== index.value) : remaining
  const next = pool[Math.floor(Math.random() * pool.length)]
  if (next === undefined)
    return
  remaining = remaining.filter(i => i !== next)
  index.value = next
}

watch(open, (value) => {
  if (value)
    draw()
}, { immediate: true })
</script>

<template>
  <AppModal
    v-model:open="open"
    title="随心飞"
    description="随机推荐一个应用，可以换一站，或在新标签页打开它。"
    :ui="{ content: 'sm:max-w-sm max-h-[90dvh] overflow-y-auto *:data-[slot=dialog-close]:rounded-full *:data-[slot=dialog-close]:bg-background/90 *:data-[slot=dialog-close]:shadow-sm' }"
  >
    <div v-if="destination" class="flight-ticket">
      <div aria-live="polite" aria-atomic="true">
        <HomeDestinationArt :key="index" :app="destination" :index="index" />
        <div class="flight-ticket__copy">
          <h2>{{ destination.name }}</h2>
          <p>{{ destination.description }}</p>
        </div>
      </div>
      <div class="flight-ticket__actions">
        <button type="button" @click="draw">
          <DicesIcon class="size-4" aria-hidden="true" />
          换一站
        </button>
        <a :href="destination.origin" target="_blank" rel="noopener noreferrer">
          打开应用
          <ArrowUpRightIcon class="size-4" aria-hidden="true" />
          <span class="sr-only">，在新标签页打开{{ destination.name }}</span>
        </a>
      </div>
    </div>
  </AppModal>
</template>

<style scoped>
.flight-ticket {
  background: var(--ui-bg);
  color: var(--ui-text-highlighted);
}

.flight-ticket__copy {
  padding: 0.25rem 1.5rem 1rem;
  text-align: center;
}

.flight-ticket__copy h2 {
  font-size: 1.5rem;
  font-weight: 700;
}

.flight-ticket__copy p {
  margin-top: 0.375rem;
  min-height: 2lh;
  color: var(--ui-text-muted);
  text-wrap: balance;
}

.flight-ticket__actions {
  display: flex;
  gap: 0.75rem;
  padding: 1.125rem;
  border-top: 2px dashed var(--ui-border);
}

.flight-ticket__actions > * {
  display: inline-flex;
  flex: 1;
  min-height: 2.75rem;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  border-radius: 0.875rem;
  background: var(--ui-bg-muted);
  font-weight: 600;
  cursor: pointer;
}

.flight-ticket__actions a {
  background: #ffde75;
  color: #153453;
}

.flight-ticket__actions > :hover {
  box-shadow: inset 0 0 0 1px currentColor;
}
</style>
