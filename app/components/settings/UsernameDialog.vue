<script setup lang="ts">
import { AtSignIcon, CheckIcon, GlobeIcon, InfoIcon, XIcon } from '@lucide/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Field,
  FieldError,
  FieldLabel,
} from '@/components/ui/field'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group'
import { Spinner } from '@/components/ui/spinner'
import {
  getUsernameUpdateErrorMessage,
  isTemporaryUsername,
  normalizeUsername,
  USERNAME_MAX_LENGTH,
} from '~/utils/username'

interface Props {
  /** Current user login handle */
  currentLogin?: string | null
  /** Current user ID for distinguishing self vs others during availability lookup */
  userId?: string | null
  /** External disable flag (e.g. restricted test account) */
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  currentLogin: null,
  userId: null,
  disabled: false,
})

const emit = defineEmits<{
  /** Emitted after the custom ID is successfully saved */
  updated: [login: string]
}>()

const open = defineModel<boolean>('open', { default: false })

const { setUsername } = useTcbAuth()
const usernameInput = ref('')
const serverError = ref('')
const submitting = ref(false)

const {
  validationError,
  ruleChecks,
  status: availabilityStatus,
  canSubmit,
  reset: resetAvailability,
} = useUsernameAvailability(usernameInput, () => props.userId)

const hasTemporaryUsername = computed(() => isTemporaryUsername(props.currentLogin))
const dialogTitle = computed(() => (hasTemporaryUsername.value ? '修改用户名' : '设置用户名'))
const submitLabel = computed(() => {
  if (submitting.value)
    return '保存中'
  return hasTemporaryUsername.value ? '确认修改' : '确认设置'
})

const displayError = computed(() => {
  if (serverError.value)
    return serverError.value
  if (validationError.value)
    return validationError.value
  if (availabilityStatus.value === 'taken')
    return '该用户名已被占用，请换一个试试'
  return ''
})

const previewBadge = computed(() => {
  switch (availabilityStatus.value) {
    case 'checking':
      return { label: '检测中', tone: 'neutral' as const }
    case 'available':
      return { label: '可用', tone: 'success' as const }
    case 'taken':
      return { label: '已被占用', tone: 'danger' as const }
    case 'invalid':
      return { label: '格式待调整', tone: 'warning' as const }
    case 'error':
      return { label: '提交时校验', tone: 'neutral' as const }
    default:
      return { label: '主页预览', tone: 'neutral' as const }
  }
})

watch(() => props.userId, () => {
  open.value = false
})

watch(open, () => {
  usernameInput.value = ''
  serverError.value = ''
  resetAvailability()
})

function onUsernameInputChange() {
  usernameInput.value = normalizeUsername(usernameInput.value)
  serverError.value = ''
}

function handleInteractOutside(event: Event) {
  if (submitting.value)
    event.preventDefault()
}

async function confirmSetUsername() {
  if (!open.value || !props.userId || submitting.value || props.disabled || !canSubmit.value || (props.currentLogin && !isTemporaryUsername(props.currentLogin)))
    return
  usernameInput.value = normalizeUsername(usernameInput.value)
  const uid = props.userId
  const saved = usernameInput.value
  try {
    submitting.value = true
    serverError.value = ''
    await setUsername(saved)
    if (!open.value || uid !== props.userId)
      return
    open.value = false
    emit('updated', saved)
  }
  catch (err: unknown) {
    if (open.value && uid === props.userId)
      serverError.value = getUsernameUpdateErrorMessage(err)
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      :show-close-button="!submitting"
      @interact-outside="handleInteractOutside"
      @escape-key-down="handleInteractOutside"
    >
      <form @submit.prevent="confirmSetUsername">
        <DialogHeader>
          <div class="flex items-start gap-3">
            <span class="ylf-icon-tile mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl">
              <AtSignIcon class="size-5" aria-hidden="true" />
            </span>
            <div class="min-w-0">
              <DialogTitle>{{ dialogTitle }}</DialogTitle>
              <DialogDescription class="mt-1">
                用户名将用于你的个人主页地址
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div class="flex flex-col gap-5 px-6 pb-6">
          <div class="ylf-username-preview rounded-xl border px-3.5 py-3">
            <div class="flex items-center justify-between gap-2">
              <span class="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <GlobeIcon class="size-3.5" aria-hidden="true" />
                公开主页地址
              </span>
              <span
                class="ylf-username-status inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                :data-tone="previewBadge.tone"
              >
                <Spinner v-if="availabilityStatus === 'checking'" class="size-3" />
                <CheckIcon v-else-if="availabilityStatus === 'available'" class="size-3" aria-hidden="true" />
                {{ previewBadge.label }}
              </span>
            </div>
            <p class="mt-1.5 truncate font-mono text-xs sm:text-sm">
              <span class="text-muted-foreground">yunle.fun/u/</span>
              <span :class="usernameInput ? 'font-semibold text-primary' : 'text-muted-foreground/70'">
                {{ usernameInput || 'your_id' }}
              </span>
            </p>
          </div>

          <Alert>
            <InfoIcon />
            <AlertTitle>{{ hasTemporaryUsername ? '临时用户名可修改一次' : '用户名设置后不可更改' }}</AlertTitle>
            <AlertDescription>
              {{ hasTemporaryUsername ? '这是系统生成的临时用户名，请设置你想长期使用的用户名；确认后将无法自行修改。' : '请仔细确认拼写，保存后将无法自行修改。' }}
            </AlertDescription>
          </Alert>

          <Field :data-invalid="!!displayError">
            <div class="flex items-center justify-between gap-2">
              <FieldLabel for="profile-username-input">
                用户名
              </FieldLabel>
              <span class="text-xs tabular-nums text-muted-foreground">
                {{ usernameInput.length }}/{{ USERNAME_MAX_LENGTH }}
              </span>
            </div>
            <InputGroup :data-invalid="!!displayError">
              <InputGroupInput
                id="profile-username-input"
                v-model="usernameInput"
                placeholder="请输入用户名"
                autocomplete="username"
                autocapitalize="none"
                spellcheck="false"
                :maxlength="USERNAME_MAX_LENGTH"
                :disabled="submitting || disabled"
                :aria-invalid="!!displayError"
                @input="onUsernameInputChange"
              />
              <InputGroupAddon>
                <AtSignIcon />
              </InputGroupAddon>
              <InputGroupAddon
                v-if="availabilityStatus === 'checking' || availabilityStatus === 'available'"
                align="inline-end"
              >
                <Spinner v-if="availabilityStatus === 'checking'" class="size-4 text-muted-foreground" />
                <CheckIcon v-else class="size-4 text-[var(--ylf-status-success-text)]" aria-hidden="true" />
              </InputGroupAddon>
            </InputGroup>
            <FieldError v-if="displayError">
              {{ displayError }}
            </FieldError>

            <ul class="mt-1 grid gap-1.5 text-xs sm:grid-cols-3" aria-label="用户名格式要求">
              <li
                v-for="rule in ruleChecks"
                :key="rule.id"
                class="ylf-username-rule flex items-center gap-1.5 rounded-lg px-2 py-1"
                :data-state="rule.state"
              >
                <CheckIcon v-if="rule.state === 'pass'" class="size-3.5 shrink-0" aria-hidden="true" />
                <XIcon v-else-if="rule.state === 'fail'" class="size-3.5 shrink-0" aria-hidden="true" />
                <span v-else class="size-1.5 shrink-0 rounded-full bg-current opacity-60" aria-hidden="true" />
                <span class="truncate">{{ rule.label }}</span>
              </li>
            </ul>
          </Field>
        </div>

        <DialogFooter>
          <DialogClose as-child>
            <Button variant="outline" type="button" :disabled="submitting">
              取消
            </Button>
          </DialogClose>
          <Button
            type="button"
            :disabled="!canSubmit || submitting || disabled"
            @click="confirmSetUsername"
          >
            <Spinner v-if="submitting" data-icon="inline-start" />
            <CheckIcon v-else data-icon="inline-start" />
            {{ submitLabel }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
.ylf-username-preview {
  border-color: color-mix(in srgb, var(--primary) 16%, var(--border));
  background: color-mix(in srgb, var(--ylf-c-brand-soft) 55%, var(--muted));
}

.ylf-username-status {
  background: var(--muted);
  color: var(--muted-foreground);
}

.ylf-username-status[data-tone='success'] {
  background: var(--ylf-status-success-soft);
  color: var(--ylf-status-success-text);
}

.ylf-username-status[data-tone='danger'] {
  background: var(--ylf-status-danger-soft);
  color: var(--ylf-status-danger-text);
}

.ylf-username-status[data-tone='warning'] {
  background: var(--ylf-status-warning-soft);
  color: var(--ylf-status-warning-text);
}

.ylf-username-rule {
  background: var(--muted);
  color: var(--muted-foreground);
  transition:
    background-color var(--ylf-duration-fast) var(--ylf-ease-standard),
    color var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.ylf-username-rule[data-state='pass'] {
  background: var(--ylf-status-success-soft);
  color: var(--ylf-status-success-text);
}

.ylf-username-rule[data-state='fail'] {
  background: var(--ylf-status-danger-soft);
  color: var(--ylf-status-danger-text);
}
</style>
