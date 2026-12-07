<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'

export interface ShowcaseTabItem {
  id: string
  label: string
  icon: string
  badge: string
  headline: string
  summary: string
  bullets: string[]
  accent?: 'default' | 'monochrome' | 'android'
}

const props = withDefaults(defineProps<{
  sectionId: string
  title: string
  subtitle?: string
  tablistLabel: string
  tabs: ShowcaseTabItem[]
  stageWidth?: string
}>(), {
  subtitle: undefined,
  stageWidth: '16.5rem',
})

const activeTabId = ref(props.tabs[0]?.id ?? '')
const tabButtonMap = new Map<string, HTMLButtonElement>()

function setTabButtonRef(id: string, el: Element | ComponentPublicInstance | null) {
  if (el instanceof HTMLButtonElement)
    tabButtonMap.set(id, el)
  else
    tabButtonMap.delete(id)
}

watch(
  () => props.tabs,
  (nextTabs) => {
    if (!nextTabs.some(tab => tab.id === activeTabId.value))
      activeTabId.value = nextTabs[0]?.id ?? ''
  },
)

function handleTabKeydown(event: KeyboardEvent, index: number) {
  if (props.tabs.length === 0)
    return
  let nextIndex: number | null = null
  if (event.key === 'ArrowRight')
    nextIndex = (index + 1) % props.tabs.length
  else if (event.key === 'ArrowLeft')
    nextIndex = (index - 1 + props.tabs.length) % props.tabs.length
  else if (event.key === 'Home')
    nextIndex = 0
  else if (event.key === 'End')
    nextIndex = props.tabs.length - 1

  if (nextIndex === null)
    return
  event.preventDefault()
  const targetTab = props.tabs[nextIndex]
  if (!targetTab)
    return
  activeTabId.value = targetTab.id
  tabButtonMap.get(targetTab.id)?.focus()
}
</script>

<template>
  <section
    :aria-labelledby="`${sectionId}-title`"
    class="space-y-4"
  >
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 :id="`${sectionId}-title`" class="app-detail-label mb-0!">
        {{ title }}
      </h2>
      <span v-if="subtitle" class="text-xs text-dimmed">
        {{ subtitle }}
      </span>
    </div>

    <div
      class="landing-showcase rounded-[var(--ylf-radius-lg)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg-elevated)]/65 p-4 sm:p-5"
      :style="{ '--showcase-stage-width': stageWidth }"
    >
      <div
        role="tablist"
        :aria-label="tablistLabel"
        class="landing-tablist"
      >
        <button
          v-for="(tab, index) in tabs"
          :id="`${sectionId}-tab-${tab.id}`"
          :key="tab.id"
          :ref="(el) => setTabButtonRef(tab.id, el)"
          type="button"
          role="tab"
          :data-platform="tab.id"
          :data-accent="tab.accent || 'default'"
          :aria-selected="activeTabId === tab.id"
          :aria-controls="`${sectionId}-panel-${tab.id}`"
          :tabindex="activeTabId === tab.id ? 0 : -1"
          class="landing-tab"
          :class="{ 'is-active': activeTabId === tab.id }"
          @click="activeTabId = tab.id"
          @keydown="handleTabKeydown($event, index)"
        >
          <Icon
            :name="tab.icon"
            class="landing-tab__icon size-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>{{ tab.label }}</span>
        </button>
      </div>

      <div class="landing-tabpanels mt-4 border-t border-[var(--ui-border-muted)] pt-4">
        <div
          v-for="tab in tabs"
          :id="`${sectionId}-panel-${tab.id}`"
          :key="tab.id"
          role="tabpanel"
          :data-platform="tab.id"
          :data-accent="tab.accent || 'default'"
          :aria-labelledby="`${sectionId}-tab-${tab.id}`"
          :aria-hidden="activeTabId !== tab.id"
          :tabindex="activeTabId === tab.id ? 0 : -1"
          :inert="activeTabId !== tab.id || undefined"
          class="landing-tabpanel"
          :class="{ 'is-active': activeTabId === tab.id }"
        >
          <div class="landing-tabpanel__grid">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="landing-showcase__badge font-mono text-[11px] font-medium">
                  {{ tab.badge }}
                </span>
              </div>
              <h3 class="mt-1.5 text-base font-semibold text-highlighted">
                {{ tab.headline }}
              </h3>
              <p class="mt-1 text-sm leading-relaxed text-muted">
                {{ tab.summary }}
              </p>
              <ul class="mt-3 space-y-1.5">
                <li
                  v-for="bullet in tab.bullets"
                  :key="bullet"
                  class="flex items-start gap-2 text-xs leading-relaxed text-muted"
                >
                  <Icon
                    name="i-lucide-check"
                    class="landing-showcase__check mt-0.5 size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{{ bullet }}</span>
                </li>
              </ul>
            </div>

            <div class="min-w-0">
              <slot
                name="stage"
                :tab="tab"
                :active="activeTabId === tab.id"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.landing-tablist {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  padding: 0.25rem;
  border: 1px solid var(--ui-border-muted);
  border-radius: var(--ylf-radius);
  background: var(--ui-bg-muted);
}

.landing-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.4375rem 0.75rem;
  border-radius: var(--ylf-radius-sm);
  color: var(--ui-text-muted);
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  user-select: none;
  transition:
    background-color 140ms var(--ylf-ease-standard),
    color 140ms var(--ylf-ease-standard),
    box-shadow 140ms var(--ylf-ease-standard);
}

.landing-tab:hover:not(.is-active) {
  color: var(--ui-text-highlighted);
}

.landing-tab:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-accent, var(--ui-primary)) 75%, transparent);
  outline-offset: 2px;
}

.landing-tab.is-active {
  background: var(--ui-bg);
  color: var(--ui-text-highlighted);
  box-shadow:
    0 1px 2px rgb(0 0 0 / 6%),
    inset 0 0 0 1px var(--ui-border-muted);
}

.dark .landing-tab.is-active {
  background: var(--ylf-surface-hover);
  box-shadow:
    0 1px 2px rgb(0 0 0 / 28%),
    inset 0 0 0 1px var(--ui-border);
}

.landing-tab.is-active .landing-tab__icon {
  color: var(--app-accent, var(--ui-primary));
}

.landing-tab[data-accent='monochrome'].is-active .landing-tab__icon {
  color: var(--ui-text-highlighted);
}

.landing-tab[data-accent='android'].is-active .landing-tab__icon {
  color: #15803d;
}

.dark .landing-tab[data-accent='android'].is-active .landing-tab__icon {
  color: #34d399;
}

/* Stack all tabpanels in one grid cell so icons stay mounted and height stays constant. */
.landing-tabpanels {
  display: grid;
}

.landing-tabpanel {
  --panel-accent: var(--app-accent, var(--ui-primary));
  grid-area: 1 / 1;
  min-width: 0;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition:
    opacity 150ms var(--ylf-ease-standard),
    visibility 0ms linear 150ms;
}

.landing-tabpanel[data-accent='monochrome'] {
  --panel-accent: var(--ui-text-highlighted);
}

.landing-tabpanel[data-accent='android'] {
  --panel-accent: #15803d;
}

.dark .landing-tabpanel[data-accent='android'] {
  --panel-accent: #34d399;
}

.landing-tabpanel.is-active {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transition:
    opacity 150ms var(--ylf-ease-standard),
    visibility 0ms linear 0ms;
}

.landing-tabpanel__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.25rem;
}

@media (min-width: 1024px) {
  .landing-tabpanel__grid {
    grid-template-columns: minmax(0, 1fr) var(--showcase-stage-width, 16.5rem);
    align-items: center;
  }
}

.landing-showcase__badge,
.landing-showcase__check {
  color: var(--panel-accent, var(--app-accent, var(--ui-primary)));
}

@media (prefers-reduced-motion: reduce) {
  .landing-tab,
  .landing-tabpanel {
    transition: none;
  }
}
</style>
