<script setup lang="ts">
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxPortal,
  ComboboxRoot,
  ComboboxTrigger,
} from 'reka-ui'
import { menuItem, menuSurface } from '~/components/ui/surface'
import { explorerCategories } from '~/config/app-explorer'

defineProps<{ disabled?: boolean }>()
// The catalog is a source of suggestions. Authors can keep their own categories.
const category = defineModel<string>({ required: true })
</script>

<template>
  <AppFormField v-slot="{ id }" label="分类">
    <ComboboxRoot
      v-slot="{ open }" v-model="category" :disabled="disabled" open-on-click
      :reset-search-term-on-blur="false" :reset-model-value-on-clear="false"
    >
      <ComboboxAnchor class="market-control flex h-(--market-control-height) items-center border border-input">
        <ComboboxInput
          :id="id" v-model="category" data-slot="combobox-input" maxlength="40" placeholder="选择或输入"
          class="h-full min-w-0 flex-1 bg-transparent pl-3 text-sm outline-none placeholder:text-muted"
        />
        <ComboboxTrigger type="button" aria-label="展开分类" class="grid size-10 shrink-0 place-items-center text-muted">
          <Icon name="i-lucide-chevron-down" class="size-4 motion-safe:transition-transform" :class="{ 'rotate-180': open }" aria-hidden="true" />
        </ComboboxTrigger>
      </ComboboxAnchor>
      <ComboboxPortal>
        <ComboboxContent
          position="popper" align="start" :side-offset="5" :collision-padding="10"
          :class="menuSurface" class="z-50 max-h-[min(18rem,var(--reka-combobox-content-available-height))] w-(--reka-combobox-trigger-width) overflow-y-auto overscroll-contain border p-1"
        >
          <ComboboxEmpty class="px-3 py-2 text-sm text-muted">
            将使用自定义分类
          </ComboboxEmpty>
          <ComboboxItem
            v-for="item in explorerCategories" :key="item.id" :value="item.label"
            :class="menuItem" class="flex items-center outline-none data-[state=checked]:bg-primary/10 data-[state=checked]:text-primary"
          >
            {{ item.label }}
            <ComboboxItemIndicator class="ml-auto flex">
              <Icon name="i-lucide-check" class="size-4" aria-hidden="true" />
            </ComboboxItemIndicator>
          </ComboboxItem>
        </ComboboxContent>
      </ComboboxPortal>
    </ComboboxRoot>
  </AppFormField>
</template>
