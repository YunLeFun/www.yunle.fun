<script setup lang="ts">
import {
  ArrowRightIcon,
  CircleCheckIcon,
  HourglassIcon,
  InfoIcon,
  KeyRoundIcon,
  LoaderCircleIcon,
  LogOutIcon,
  MessageSquareWarningIcon,
  RefreshCwIcon,
  ShieldAlertIcon,
  ShieldBanIcon,
  SnowflakeIcon,
  Undo2Icon,
  WifiOffIcon,
} from '@lucide/vue'
import { isValidAccessTimestamp } from '~~/shared/utils/account-access'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'

definePageMeta({ layout: false })

useSeoMeta({
  title: '账号状态',
  description: '查看账号限制、注销恢复期限与申诉方式',
})

const route = useRoute()
const returnTarget = computed(() => authReturnTarget(route))
const epoch = useState('auth_epoch', () => 0)
let disposed = false
let operation = 0

const { access, loading, refresh, recoverAccount } = useAccountAccess()
const { user, logout, startLogin } = useTcbAuth()
const toast = useAppToast()
const recovering = ref(false)
const showRecoverConfirm = ref(false)

const unavailableView = computed(() => {
  const reason = access.value.unavailableReason
  if (reason === 'network' || reason === 'timeout') {
    return {
      label: reason === 'timeout' ? '网络请求超时' : '网络连接异常',
      title: '暂时无法核验账号状态',
      alertTitle: '当前网络暂时无法连接云乐坊状态服务',
      alertDescription: '你的账号大概率没有异常，只是当前网络无法完成安全核验。为保护账号与资产，核验恢复前暂不放行。',
      showProxyTips: true,
      isSessionExpired: false,
      diagnosticLabel: reason === 'timeout' ? '网络请求超时' : '无法连接状态服务',
    }
  }
  if (reason === 'session_expired') {
    return {
      label: '登录态已失效',
      title: '登录状态已过期',
      alertTitle: '当前登录凭证已失效',
      alertDescription: '这通常是因为会话已过期或在其他设备退出登录，并非账号被封禁。请重新登录后继续使用。',
      showProxyTips: false,
      isSessionExpired: true,
      diagnosticLabel: '',
    }
  }
  return {
    label: '状态核验异常',
    title: '暂时无法核验账号状态',
    alertTitle: '账号状态服务暂不可用',
    alertDescription: '云乐坊状态服务正在短暂恢复中，并非你的账号存在异常。为保护账号与资产，敏感功能暂时不会放行，请稍后重试。',
    showProxyTips: false,
    isSessionExpired: false,
    diagnosticLabel: '',
  }
})

const statusMeta = computed(() => {
  switch (access.value.state) {
    case 'deletion_pending':
      return {
        icon: HourglassIcon,
        label: '等待用户决定',
        title: '账号注销冷静期',
      }
    case 'deletion_finalizing':
      return {
        icon: LoaderCircleIcon,
        label: '正在安全清理',
        title: '账号正在完成注销',
      }
    case 'admin_banned':
      return {
        icon: ShieldBanIcon,
        label: '访问受到限制',
        title: '账号已被封禁',
      }
    case 'unavailable': {
      const reason = access.value.unavailableReason
      return {
        icon: unavailableView.value.isSessionExpired
          ? KeyRoundIcon
          : (reason === 'network' || reason === 'timeout')
              ? WifiOffIcon
              : ShieldAlertIcon,
        label: unavailableView.value.label,
        title: unavailableView.value.title,
      }
    }
    default:
      return {
        icon: CircleCheckIcon,
        label: '访问不受限制',
        title: '账号状态正常',
      }
  }
})

function formatChinaTime(value?: number | null) {
  if (!isValidAccessTimestamp(value))
    return '待核查'
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value))
}

function beginCheck() {
  const id = ++operation
  const started = epoch.value
  const path = route.fullPath
  const userId = user.value?.id
  const current = () => !disposed && operation === id && epoch.value === started
    && user.value?.id === userId && route.fullPath === path
  return { userId, current }
}

function returnAfterCheck() {
  return navigateTo(authLocation(returnTarget.value), { replace: true })
}

async function handleRecover() {
  if (!access.value.recoverable || recovering.value || loading.value)
    return
  const { userId, current } = beginCheck()
  if (!userId)
    return
  recovering.value = true
  try {
    const resolved = await recoverAccount(userId)
    if (!current())
      return
    showRecoverConfirm.value = false
    if (resolved.restricted)
      return
    toast.add({
      title: '账号已恢复',
      description: '现有资料、会员、云币和登录绑定保持不变',
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
    await returnAfterCheck()
  }
  catch {
    if (!current())
      return
    toast.add({ title: '恢复失败', description: '请稍后重试', color: 'error' })
    await refresh(userId, true)
  }
  finally {
    recovering.value = false
  }
}

async function handleRecheck(silent = false, force = true) {
  if (force && loading.value)
    return
  const { userId, current } = beginCheck()
  if (!userId)
    return
  const resolved = await refresh(userId, force)
  if (!current())
    return
  if (!resolved.restricted) {
    if (!silent) {
      toast.add({
        title: '账号状态已恢复正常',
        color: 'success',
        icon: 'i-lucide-circle-check',
      })
    }
    await returnAfterCheck()
    return
  }
  if (!silent && resolved.state === 'unavailable') {
    const reason = resolved.unavailableReason
    toast.add({
      title: reason === 'session_expired'
        ? '登录状态已过期'
        : (reason === 'network' || reason === 'timeout')
            ? '仍无法连接状态服务'
            : '账号状态服务暂不可用',
      description: reason === 'session_expired'
        ? '请点击「重新登录」刷新会话。'
        : (reason === 'network' || reason === 'timeout')
            ? '请检查当前网络，或将 *.yunle.fun 加入代理/VPN 直连规则后再试。'
            : '请稍后再试。',
      color: 'warning',
    })
  }
}

const relogging = shallowRef(false)
async function handleRelogin() {
  if (relogging.value)
    return
  operation++
  relogging.value = true
  try {
    await startLogin({ redirect: returnTarget.value })
  }
  catch {
    relogging.value = false
    toast.add({ title: '无法跳转登录页', description: '请稍后重试', color: 'error' })
  }
}

function handleNetworkOnline() {
  if (!relogging.value && access.value.state === 'unavailable' && access.value.unavailableReason !== 'session_expired' && !loading.value)
    void handleRecheck(true)
}

onMounted(() => {
  window.addEventListener('online', handleNetworkOnline)
  void handleRecheck(true, false)
})

onBeforeUnmount(() => {
  disposed = true
  window.removeEventListener('online', handleNetworkOnline)
})
</script>

<template>
  <div
    data-slot="account-status-page"
    class="relative isolate min-h-dvh"
  >
    <div
      data-slot="account-status-background"
      class="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      <div class="absolute inset-0 bg-background" />
      <div
        class="absolute -top-28 left-1/2 size-72 -translate-x-1/2 rounded-full bg-primary/15 blur-3xl sm:size-96"
      />
      <div
        class="absolute right-[-7rem] bottom-[-5rem] size-64 rounded-full bg-warning/15 blur-3xl sm:size-80"
      />
    </div>

    <main
      class="account-status-main relative z-10 mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:px-6 sm:py-10"
    >
      <Card class="w-full gap-0 rounded-3xl py-0 shadow-xl">
        <CardHeader
          class="rounded-none border-b border-border bg-gradient-to-br from-warning/15 via-card to-destructive/10 px-5 py-5 sm:px-7 sm:py-6"
        >
          <div class="flex min-w-0 items-start gap-4">
            <div
              class="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-warning/25 bg-card text-warning shadow-sm sm:size-14"
            >
              <component
                :is="statusMeta.icon"
                aria-hidden="true"
                :class="{ 'animate-spin': access.state === 'deletion_finalizing' }"
              />
            </div>

            <div class="min-w-0 flex-1 pt-0.5">
              <p class="text-xs leading-5 font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                Account status
              </p>
              <CardTitle class="mt-0.5 text-xl font-semibold text-balance sm:text-2xl">
                <h1>{{ statusMeta.title }}</h1>
              </CardTitle>
              <CardDescription class="mt-1 text-xs">
                {{ statusMeta.label }}
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent class="flex flex-col gap-4 px-4 py-5 sm:gap-5 sm:px-7 sm:py-6">
          <template v-if="access.state === 'deletion_pending'">
            <Alert variant="warning" class="rounded-2xl px-4 py-3.5">
              <SnowflakeIcon aria-hidden="true" />
              <AlertTitle>冷静期内账号功能已冻结</AlertTitle>
              <AlertDescription class="mt-1 leading-6 text-pretty">
                会员、云币、支付、AI、存储和第三方授权均已冻结。登录不会自动撤销注销，只有你主动恢复后才能继续使用。
              </AlertDescription>
            </Alert>

            <Card size="sm" class="gap-2 border border-border/70 bg-muted/55 py-4 ring-0">
              <CardHeader class="gap-1 px-4">
                <CardDescription>可恢复截止时间</CardDescription>
                <CardTitle class="text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
                  <time :datetime="isValidAccessTimestamp(access.scheduledAt) ? new Date(access.scheduledAt).toISOString() : undefined">
                    {{ formatChinaTime(access.scheduledAt) }}
                  </time>
                </CardTitle>
              </CardHeader>
              <CardContent class="px-4">
                <p class="text-xs leading-5 text-muted-foreground">
                  中国标准时间（UTC+8）；服务端在该时刻收到并成功提交的恢复请求才有效。
                </p>
              </CardContent>
            </Card>
          </template>

          <template v-else-if="access.state === 'deletion_finalizing'">
            <Alert variant="destructive" class="rounded-2xl px-4 py-3.5">
              <LoaderCircleIcon class="animate-spin" aria-hidden="true" />
              <AlertTitle>注销已进入不可撤销阶段</AlertTitle>
              <AlertDescription class="mt-1 leading-6 text-pretty">
                已超过可恢复截止时间，系统正在删除公开资料与认证身份。账号绑定将在全部清理成功后统一释放。
              </AlertDescription>
            </Alert>
            <p class="px-1 text-sm leading-6 text-muted-foreground">
              若超过 24 小时仍未完成，我们会发送延迟通知；你也可以通过私密客服渠道联系我们。
            </p>
          </template>

          <template v-else-if="access.state === 'admin_banned'">
            <Card size="sm" class="border border-border/70 bg-muted/55 ring-0">
              <CardContent class="px-4">
                <dl class="grid gap-4 text-sm">
                  <div class="grid gap-1">
                    <dt class="text-muted-foreground">
                      公开原因
                    </dt>
                    <dd class="font-medium text-foreground">
                      {{ access.publicReason }}
                    </dd>
                  </div>
                  <div class="grid gap-1">
                    <dt class="text-muted-foreground">
                      封禁期限
                    </dt>
                    <dd class="font-medium text-foreground tabular-nums">
                      {{ access.permanent ? '永久' : formatChinaTime(access.expiresAt) }}
                    </dd>
                  </div>
                  <div class="grid gap-1">
                    <dt class="text-muted-foreground">
                      案件编号
                    </dt>
                    <dd class="break-all font-mono font-medium text-foreground">
                      {{ access.caseId || '待核查' }}
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          </template>

          <template v-else-if="access.state === 'unavailable'">
            <Alert variant="warning" class="rounded-2xl px-4 py-3.5">
              <ShieldAlertIcon aria-hidden="true" />
              <AlertTitle>{{ unavailableView.alertTitle }}</AlertTitle>
              <AlertDescription class="mt-1 leading-6 text-pretty">
                {{ unavailableView.alertDescription }}
              </AlertDescription>
            </Alert>

            <Card
              v-if="unavailableView.showProxyTips"
              size="sm"
              class="border border-border/70 bg-muted/55 ring-0"
            >
              <CardHeader class="gap-1 px-4 pb-2">
                <CardTitle class="text-sm font-semibold">
                  排查建议
                </CardTitle>
              </CardHeader>
              <CardContent class="px-4 text-xs leading-5 text-muted-foreground">
                <ol class="grid list-decimal gap-1.5 pl-4">
                  <li>
                    <strong class="font-medium text-foreground">检查代理或 VPN（梯子）</strong>：若开启了代理或全局 VPN，请先尝试关闭，或将 <code class="rounded bg-background px-1 py-0.5 font-mono text-[11px] text-foreground">*.yunle.fun</code>（尤其是 <code class="rounded bg-background px-1 py-0.5 font-mono text-[11px] text-foreground">api.yunle.fun</code>、<code class="rounded bg-background px-1 py-0.5 font-mono text-[11px] text-foreground">auth.yunle.fun</code>）加入直连规则后点击「重新检查」。
                  </li>
                  <li>
                    <strong class="font-medium text-foreground">检查当前网络</strong>：可尝试切换 Wi‑Fi / 移动网络，或确认未被公司/校园防火墙拦截。
                  </li>
                </ol>
                <p v-if="unavailableView.diagnosticLabel" class="mt-2.5 text-[11px] text-muted-foreground/90">
                  异常类型：{{ unavailableView.diagnosticLabel }}
                </p>
              </CardContent>
            </Card>

            <p v-else-if="!unavailableView.isSessionExpired" class="px-1 text-xs leading-5 text-muted-foreground">
              若持续无法恢复，也可检查代理 / VPN 是否影响了 *.yunle.fun 的连接，稍后点击「重新检查」。
            </p>
          </template>
        </CardContent>

        <CardFooter
          class="flex flex-col gap-3 rounded-b-3xl border-t border-border bg-muted/35 px-4 py-4 sm:px-7 sm:py-5"
        >
          <Button
            v-if="access.state === 'deletion_pending'"
            variant="brand"
            size="lg"
            class="min-h-12 w-full"
            :disabled="!access.recoverable || loading || recovering"
            @click="showRecoverConfirm = true"
          >
            <Spinner v-if="recovering" />
            <Undo2Icon v-else data-icon="inline-start" />
            {{ recovering ? '正在恢复…' : '恢复账号' }}
          </Button>

          <Button
            v-else-if="access.state === 'admin_banned'"
            as-child
            variant="brand"
            size="lg"
            class="min-h-12 w-full"
          >
            <NuxtLink :to="access.appealUrl || '/docs/contact?topic=appeal'">
              <MessageSquareWarningIcon data-icon="inline-start" />
              提交申诉
            </NuxtLink>
          </Button>

          <Button
            v-else-if="access.state === 'unavailable' && unavailableView.isSessionExpired"
            variant="brand"
            size="lg"
            class="min-h-12 w-full"
            :disabled="relogging"
            @click="handleRelogin"
          >
            <KeyRoundIcon data-icon="inline-start" />
            重新登录
          </Button>

          <Button
            v-else-if="access.state === 'unavailable'"
            variant="brand"
            size="lg"
            class="min-h-12 w-full"
            :disabled="loading"
            @click="handleRecheck(false)"
          >
            <Spinner v-if="loading" />
            <RefreshCwIcon v-else data-icon="inline-start" />
            {{ loading ? '正在检查…' : '重新检查' }}
          </Button>

          <Button
            v-else-if="access.state === 'active' && user?.id"
            as-child
            variant="brand"
            size="lg"
            class="min-h-12 w-full"
          >
            <NuxtLink :to="returnTarget">
              <ArrowRightIcon data-icon="inline-start" />
              返回云乐坊
            </NuxtLink>
          </Button>

          <Button
            variant="outline"
            size="lg"
            class="min-h-12 w-full"
            @click="logout"
          >
            <LogOutIcon data-icon="inline-start" />
            退出登录
          </Button>
        </CardFooter>
      </Card>
    </main>

    <Dialog v-model:open="showRecoverConfirm">
      <DialogContent class="max-w-[calc(100%-1.5rem)] sm:max-w-md">
        <DialogHeader>
          <div class="flex items-start gap-3 pr-8">
            <div class="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Undo2Icon aria-hidden="true" />
            </div>
            <div class="grid gap-1.5 text-left">
              <DialogTitle>确认恢复账号</DialogTitle>
              <DialogDescription class="leading-5">
                恢复后账号功能将重新开放，现有资料、会员、云币和登录绑定保持不变。
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div class="px-6 pb-5">
          <Alert variant="info" class="rounded-xl px-3 py-3">
            <InfoIcon aria-hidden="true" />
            <AlertTitle>仅由本次确认触发</AlertTitle>
            <AlertDescription class="mt-1 leading-5">
              登录或打开邮件不会自动撤销注销申请。
            </AlertDescription>
          </Alert>
        </div>

        <DialogFooter class="pb-[calc(env(safe-area-inset-bottom)+1rem)] sm:pb-4">
          <DialogClose as-child>
            <Button variant="outline" class="min-h-11 w-full sm:w-auto" :disabled="recovering">
              继续注销
            </Button>
          </DialogClose>
          <Button
            variant="brand"
            class="min-h-11 w-full sm:w-auto"
            :disabled="!access.recoverable || loading || recovering"
            @click="handleRecover"
          >
            <Spinner v-if="recovering" />
            <Undo2Icon v-else data-icon="inline-start" />
            {{ recovering ? '正在恢复…' : '确认恢复' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>

<style scoped>
.account-status-main {
  justify-content: flex-start;
}

@media (min-height: 700px) {
  .account-status-main {
    justify-content: center;
  }
}
</style>
