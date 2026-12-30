<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formFieldIdKey } from '@/utils/formField'

type SelectItemValue = string | number | Record<string, unknown>

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  class?: HTMLAttributes['class']
  disabled?: boolean
  items: readonly SelectItemValue[]
  labelKey?: string
  placeholder?: string
  valueKey?: string
}>(), {
  labelKey: 'label',
  valueKey: 'value',
})

const model = defineModel<string | number>()
const fieldId = inject(formFieldIdKey, undefined)
const attrs = useAttrs()
const controlId = computed(() => attrs.id as string | undefined || fieldId?.controlId)
const usesFieldContext = computed(() => controlId.value === fieldId?.controlId)
const ariaDescribedby = computed(() => attrs['aria-describedby'] as string | undefined
  || (usesFieldContext.value && fieldId?.hasDescription.value ? fieldId.descriptionId : undefined))
const ariaInvalid = computed(() => attrs['aria-invalid'] as string | boolean | undefined
  ?? (usesFieldContext.value && fieldId?.invalid.value ? true : undefined))
const ariaRequired = computed(() => attrs['aria-required'] as string | boolean | undefined
  ?? (usesFieldContext.value && fieldId?.required.value ? true : undefined))

const normalizedItems = computed(() => props.items.map((item) => {
  if (typeof item === 'string' || typeof item === 'number')
    return { label: String(item), value: item, color: undefined }

  return {
    label: String(item[props.labelKey] ?? item[props.valueKey] ?? ''),
    value: item[props.valueKey] as string | number,
    color: typeof item.color === 'string' ? item.color : undefined,
  }
}))
const selectedItem = computed(() => normalizedItems.value.find(item => item.value === model.value))
</script>

<template>
  <Select v-model="model" :disabled="disabled">
    <SelectTrigger
      v-bind="$attrs"
      :id="controlId"
      class="w-full min-w-0 data-[state=open]:border-ring motion-safe:[&>svg]:transition-transform [&[data-state=open]>svg]:rotate-180"
      :class="props.class"
      :aria-describedby="ariaDescribedby"
      :aria-invalid="ariaInvalid"
      :aria-required="ariaRequired"
    >
      <span v-if="selectedItem?.color" class="ylf-select-swatch" :style="{ backgroundColor: selectedItem.color }" aria-hidden="true" />
      <SelectValue :placeholder="placeholder" class="min-w-0 flex-1">
        <span class="truncate" :title="selectedItem?.label">{{ selectedItem?.label ?? placeholder }}</span>
      </SelectValue>
    </SelectTrigger>
    <SelectContent position="popper" align="start" :side-offset="5" :collision-padding="10">
      <SelectGroup class="p-0">
        <SelectItem v-for="item in normalizedItems" :key="item.value" :value="item.value" class="pl-2.5 [overflow-wrap:anywhere] data-[state=checked]:bg-primary/10 data-[state=checked]:text-primary">
          <span v-if="item.color" class="ylf-select-swatch" :style="{ backgroundColor: item.color }" aria-hidden="true" />
          <span class="line-clamp-2" :title="item.label">{{ item.label }}</span>
        </SelectItem>
      </SelectGroup>
    </SelectContent>
  </Select>
</template>
