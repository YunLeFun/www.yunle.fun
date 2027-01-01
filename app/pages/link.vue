<script setup lang="ts">
import { AlertCircleIcon, ArrowRightIcon, CheckCircleIcon, ShieldCheckIcon, XCircleIcon } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { accountLabel } from '~/utils/displayName'

// 桌面应用的 /link?code=… 由全局中间件保护。带码进入也只查询详情，等待本人确认。
definePageMeta({ layout: 'auth' })
useSeoMeta({ title: '连接桌面应用', robots: 'noindex' })

const { user } = useTcbAuth()
const account = computed(() => accountLabel(user.value))
const { status, draft, complete, invalid, device, message, deciding, describe, decide, reset } = useDeviceAuthorization()
const entering = computed(() => status.value === 'input' || status.value === 'loading')
const confirming = computed(() => status.value === 'ready' || deciding.value)
const outcomes = {
  approved: { title: '授权成功', icon: CheckCircleIcon, color: 'text-primary' },
  denied: { title: '已拒绝授权', icon: XCircleIcon, color: 'text-muted' },
  error: { title: '无法授权', icon: AlertCircleIcon, color: 'text-destructive' },
}
const outcome = computed(() => {
  const state = status.value
  return state === 'error' || state === 'approved' || state === 'denied' ? outcomes[state] : null
})
const politeStatusMessage = computed(() => {
  switch (status.value) {
    case 'loading':
      return '正在读取授权请求…'
    case 'ready':
      return `已读取 ${device.value?.displayName || '桌面应用'} 的授权请求，请确认是否授权`
    case 'approving':
      return '正在提交授权…'
    case 'denying':
      return '正在拒绝授权…'
    case 'approved':
      return `授权成功。请回到 ${device.value?.displayName || '桌面应用'} 完成登录。`
    case 'denied':
      return '已拒绝授权。桌面应用不会获得你的账号权限。'
    default:
      return ''
  }
})
const alertMessage = computed(() => {
  if (status.value === 'error')
    return message.value || '无法授权'
  if (confirming.value && message.value)
    return message.value
  if (entering.value && (invalid.value || message.value))
    return message.value || '授权码应为 8 位字母或数字，请核对后再试。'
  return ''
})

const resultHeading = useTemplateRef('resultHeading')
watch(resultHeading, heading => heading?.focus(), { flush: 'post' })
</script>

<template>
  <AuthPassFrame as="form" class="device-pass" @submit.prevent="describe">
    <AppStatusRegion politeness="polite" atomic class="sr-only" :message="politeStatusMessage" />
    <AppStatusRegion politeness="assertive" atomic class="sr-only" :message="alertMessage" />

    <template v-if="entering">
      <h1 class="ylf-title">
        连接桌面应用
      </h1>
      <label for="device-code" class="mt-2 block leading-6 text-muted">
        请输入桌面应用上显示的 8 位授权码
      </label>
      <AppInput
        id="device-code"
        v-model="draft"
        class="mt-4 h-14 text-center font-mono text-xl font-semibold tracking-[0.18em] uppercase caret-primary placeholder:font-normal md:text-2xl"
        placeholder="WXYZ 2345"
        autocapitalize="characters"
        autocomplete="off"
        enterkeyhint="go"
        :spellcheck="false"
        :autofocus="status === 'input'"
        :disabled="status === 'loading'"
        :aria-invalid="invalid || undefined"
        aria-describedby="device-hint"
        @input="message = ''"
      />
      <p id="device-hint" class="mt-3 flex items-start gap-1.5 text-xs leading-5 sm:text-[0.8125rem]" :class="invalid || message ? 'text-destructive' : 'text-muted'">
        <template v-if="invalid || message">
          {{ message || '授权码应为 8 位字母或数字，请核对后再试。' }}
        </template>
        <template v-else>
          <ShieldCheckIcon class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          请勿输入他人发来的授权码。
        </template>
      </p>
    </template>

    <template v-else-if="confirming && device">
      <AuthDeviceDetails :device="device" :account="account" />
      <p v-if="message" class="mt-3 text-sm text-destructive">
        {{ message }}
      </p>
    </template>

    <div v-else-if="outcome">
      <h1 ref="resultHeading" tabindex="-1" class="ylf-title flex items-center gap-2">
        <component :is="outcome.icon" :class="outcome.color" class="size-6" aria-hidden="true" />
        {{ outcome.title }}
      </h1>
      <p class="mt-2 leading-6 text-muted [overflow-wrap:anywhere]">
        <template v-if="status === 'approved'">
          请回到 <bdi>{{ device?.displayName || '桌面应用' }}</bdi>，几秒后即可完成登录。你可以关闭此页面。
        </template>
        <template v-else-if="status === 'denied'">
          桌面应用不会获得你的账号权限。你可以关闭此页面。
        </template>
        <template v-else>
          {{ message }}
        </template>
      </p>
    </div>

    <template v-if="entering || confirming || status === 'error'" #actions>
      <Button
        v-if="entering"
        class="auth-pass__action disabled:opacity-75"
        type="submit"
        size="lg"
        :disabled="!complete || status === 'loading'"
        :aria-busy="status === 'loading' || undefined"
      >
        <span>{{ status === 'loading' ? '正在读取授权请求…' : '继续' }}</span>
        <ArrowRightIcon v-if="status === 'input'" aria-hidden="true" />
      </Button>
      <template v-else-if="confirming">
        <Button type="button" size="lg" variant="outline" :disabled="deciding" :aria-busy="status === 'denying' || undefined" @click="decide(false)">
          <Spinner v-if="status === 'denying'" class="motion-reduce:animate-none" />
          拒绝
        </Button>
        <Button type="button" size="lg" class="auth-pass__action" :disabled="deciding" :aria-busy="status === 'approving' || undefined" @click="decide(true)">
          <Spinner v-if="status === 'approving'" class="motion-reduce:animate-none" />
          授权
        </Button>
      </template>
      <Button v-else type="button" size="lg" variant="outline" @click="reset">
        手动输入授权码
      </Button>
    </template>
  </AuthPassFrame>
</template>

<style scoped>
/* 新步骤的标题只接收程序焦点，链接、输入框和按钮保留键盘焦点环。 */
.device-pass :deep(.ylf-title[tabindex='-1']:focus-visible) {
  outline: none;
}

.device-pass :deep([data-slot='button']) {
  font-size: 0.9375rem;
  font-weight: 600;
}

@media (min-width: 640px) {
  .device-pass :deep([data-slot='button']) {
    height: 3rem;
  }
}
</style>
