<script setup lang="ts">
import { menuSurface } from '@/components/ui/surface'

const props = withDefaults(defineProps<{
  label: string
  align?: 'start' | 'end'
  side?: 'top' | 'bottom'
  iconOnly?: boolean
}>(), {
  align: 'start',
  side: 'bottom',
  iconOnly: false,
})

const disclosure = useTemplateRef('disclosure')
const trigger = useTemplateRef('trigger')
const panel = useTemplateRef('panel')
const openAbove = shallowRef(props.side === 'top')
const panelHeight = shallowRef<string>()

// 在小屏上优先让整个菜单出现在可视范围内，给固定页头留出 4rem。
function positionPanel() {
  if (!disclosure.value?.open || !trigger.value || !panel.value)
    return

  const rect = trigger.value.getBoundingClientRect()
  const above = rect.top - 64 - 8
  const below = window.innerHeight - rect.bottom - 8
  const height = panel.value.scrollHeight
  openAbove.value = props.side === 'top'
    ? height <= above || above > below
    : height > below && above > below
  const room = openAbove.value ? above : below
  panelHeight.value = room > 0 ? `${room}px` : undefined
}

function close() {
  if (disclosure.value)
    disclosure.value.open = false
}

function select() {
  close()
  trigger.value?.focus()
}

function escape(event: KeyboardEvent) {
  if (!disclosure.value?.open)
    return

  event.preventDefault()
  event.stopPropagation()
  select()
}

function onFocusOut(event: FocusEvent) {
  if (event.relatedTarget instanceof Node && !disclosure.value?.contains(event.relatedTarget))
    close()
}

onClickOutside(disclosure, close)
useEventListener('resize', positionPanel)
</script>

<template>
  <details ref="disclosure" class="group relative" @toggle="positionPanel" @keydown.esc="escape" @focusout="onFocusOut">
    <summary
      ref="trigger"
      data-slot="button"
      :aria-label="label"
      :title="iconOnly ? label : undefined"
      class="app-disclosure__trigger inline-flex min-h-11 cursor-pointer list-none items-center rounded-[10px] text-sm font-medium text-[var(--ylf-c-text-2)] transition-colors hover:bg-[var(--ylf-c-bg-soft)] hover:text-foreground group-open:bg-[var(--ylf-c-bg-soft)] group-open:text-foreground"
      :class="iconOnly ? 'min-w-11 justify-center' : 'gap-2 px-3'"
    >
      <slot name="trigger" />
    </summary>

    <div
      ref="panel"
      :style="{ maxHeight: panelHeight }"
      class="app-disclosure__panel absolute z-20 max-h-[calc(100dvh-5rem)] min-w-36 overflow-y-auto border p-1.5"
      :class="[
        menuSurface,
        align === 'start' ? 'start-0' : 'end-0',
        openAbove ? 'bottom-full mb-1' : 'top-full mt-1',
      ]"
    >
      <slot :select="select" :trigger="trigger" />
    </div>
  </details>
</template>

<style scoped>
.app-disclosure__panel {
  background: var(--ylf-c-surface-raised);
  border-color: var(--ui-border);
  box-shadow: 0 8px 24px rgb(0 15 40 / 12%);
}

.app-disclosure__trigger::-webkit-details-marker {
  display: none;
}

.app-disclosure__trigger:focus-visible {
  outline: 2px solid var(--ylf-c-brand);
  outline-offset: -2px;
}
</style>
