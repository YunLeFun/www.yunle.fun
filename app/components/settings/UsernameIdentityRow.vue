<script setup lang="ts">
import { AtSignIcon, CheckIcon, CopyIcon } from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { isTemporaryUsername } from '~/utils/username'

interface Props {
  /** Current user handle/login (null/empty if unset) */
  login?: string | null
  /** Visual layout variant */
  variant?: 'inline' | 'card'
  /** Horizontal alignment in inline variant */
  align?: 'between' | 'end'
  /** Whether customization action is disabled (e.g. restricted test account) */
  disabled?: boolean
  /** Whether to show a copy button for finalized handles */
  showCopy?: boolean
  /** Whether profile state failed to load and username status is unknown */
  unavailable?: boolean
  /** Whether retrying profile load */
  retrying?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  login: null,
  variant: 'inline',
  align: 'between',
  disabled: false,
  showCopy: false,
  unavailable: false,
  retrying: false,
})

const emit = defineEmits<{
  /** Emitted when the user chooses to set or replace their custom ID */
  customize: []
  /** Emitted when the user chooses to retry loading profile state */
  retry: []
}>()

const hasUsername = computed(() => Boolean(props.login?.trim()))
const hasTemporaryUsername = computed(() => isTemporaryUsername(props.login))
const canChangeUsername = computed(() => !props.unavailable && (!hasUsername.value || hasTemporaryUsername.value))
const actionLabel = computed(() => (hasTemporaryUsername.value ? '修改用户名' : '设置用户名'))
const canCopy = computed(() => !props.unavailable && props.showCopy && hasUsername.value && !hasTemporaryUsername.value)

const { copiedKey, copy } = useCopyFeedback(1600)
const copied = computed(() => copiedKey.value === 'login')

function copyHandle() {
  if (!props.login)
    return
  void copy(`@${props.login}`, 'login')
}
</script>

<template>
  <div
    class="ylf-username-row flex items-center gap-3"
    :class="variant === 'card'
      ? 'ylf-username-row--card min-h-12 justify-between rounded-xl border bg-muted/45 px-4 py-2.5'
      : align === 'end'
        ? 'min-w-0 justify-end'
        : 'min-w-0 flex-1 justify-between'"
  >
    <div class="flex min-w-0 items-center gap-2">
      <template v-if="unavailable">
        <span class="text-sm text-muted-foreground">暂时无法获取</span>
        <Badge
          variant="outline"
          class="shrink-0 border-[var(--ylf-status-warning)]/35 bg-[var(--ylf-status-warning-soft)] text-[var(--ylf-status-warning-text)]"
        >
          暂不可用
        </Badge>
      </template>
      <template v-else>
        <span v-if="hasUsername" class="inline-flex min-w-0 items-baseline font-mono text-sm">
          <span class="select-none text-primary/80" aria-hidden="true">@</span>
          <span class="truncate font-medium text-foreground">{{ login }}</span>
        </span>
        <span v-else class="text-sm text-muted-foreground">尚未设置</span>

        <Badge
          v-if="hasTemporaryUsername"
          variant="outline"
          class="shrink-0 border-[var(--ylf-status-warning)]/35 bg-[var(--ylf-status-warning-soft)] text-[var(--ylf-status-warning-text)]"
        >
          临时
        </Badge>

        <Button
          v-if="canCopy"
          type="button"
          variant="ghost"
          size="icon-sm"
          class="size-7 shrink-0 text-muted-foreground hover:text-foreground"
          :class="copied ? 'text-[var(--ylf-status-success-text)]' : ''"
          :aria-label="copied ? '已复制用户名' : '复制用户名'"
          @click="copyHandle"
        >
          <CheckIcon v-if="copied" class="size-3.5" aria-hidden="true" />
          <CopyIcon v-else class="size-3.5" aria-hidden="true" />
        </Button>
        <span v-if="canCopy" class="sr-only" role="status">{{ copied ? '已复制用户名' : '' }}</span>
      </template>
    </div>

    <Button
      v-if="unavailable"
      variant="outline"
      size="sm"
      type="button"
      class="shrink-0"
      :disabled="retrying"
      @click="emit('retry')"
    >
      {{ retrying ? '重试中' : '重新获取' }}
    </Button>

    <Badge
      v-else-if="variant === 'card' && hasUsername && !canChangeUsername"
      variant="secondary"
      class="shrink-0"
    >
      不可修改
    </Badge>

    <Button
      v-else-if="canChangeUsername"
      variant="secondary"
      size="sm"
      type="button"
      class="shrink-0 text-primary"
      :disabled="disabled"
      @click="emit('customize')"
    >
      <AtSignIcon data-icon="inline-start" aria-hidden="true" />
      {{ actionLabel }}
    </Button>
  </div>
</template>

<style scoped>
.ylf-username-row--card {
  border-color: var(--input);
  transition: border-color var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.ylf-username-row--card:hover {
  border-color: color-mix(in srgb, var(--primary) 32%, var(--input));
}
</style>
