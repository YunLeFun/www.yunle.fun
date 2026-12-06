<script setup lang="ts">
import type { OrderSummary, RewardHistoryItem } from '~/composables/useCoin'
import type { CoinPackId, CoinTransaction } from '~/types/payment'
import YlfCuteCloud from '@yunlefun/vue/components/YlfCuteCloud.vue'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { COIN_TX_TYPE_NAMES } from '~/composables/useCoin'
import { formatPrice } from '~/composables/usePaymentFlow'
import { COIN_CUSTOM_MAX, COIN_CUSTOM_MIN, COIN_PACKS, COIN_RATE_FEN } from '~/types/payment'

useSeoMeta({
  title: '我的钱包',
  description: '云币与 AI 点数余额、充值和消费记录',
})

const { user } = useTcbAuth()
const route = useRoute()
const coin = useCoin()
const recharge = useCoinRecharge()

type WalletAsset = 'coin' | 'ai-points'
const activeAsset = computed<WalletAsset>({
  get: () => route.query.asset === 'ai-points' ? 'ai-points' : 'coin',
  set: (asset) => {
    if (asset !== 'coin' && asset !== 'ai-points')
      return
    const query = { ...route.query }
    if (asset === 'ai-points')
      query.asset = asset
    else
      delete query.asset
    void navigateTo({ path: '/wallet', query }, { replace: true })
  },
})

const showModal = ref(false)

// 充值包列表（来自共享类型，保证与服务端一致）
const packs = computed(() =>
  (Object.keys(COIN_PACKS) as CoinPackId[]).map((id, index) => ({
    id,
    coin: COIN_PACKS[id].coin,
    amount: COIN_PACKS[id].amount,
    // 标记一个推荐档位，提升转化引导
    popular: index === 1,
  })),
)

// 自定义充值额度
const customCoin = ref<number | null>(null)
const quickAddOptions = [100, 500, 1000, 5000]

const customError = computed(() => {
  const v = customCoin.value
  if (v == null || Number.isNaN(v))
    return ''
  if (!Number.isInteger(v))
    return '请输入整数云币'
  if (v < COIN_CUSTOM_MIN)
    return `最少充值 ${COIN_CUSTOM_MIN} 云币`
  if (v > COIN_CUSTOM_MAX)
    return `单次最多 ${COIN_CUSTOM_MAX.toLocaleString()} 云币`
  return ''
})
const customValid = computed(() =>
  customCoin.value != null && customCoin.value > 0 && !customError.value,
)
const customPrice = computed(() =>
  customValid.value ? (customCoin.value as number) * COIN_RATE_FEN : 0,
)

function quickFill(v: number) {
  customCoin.value = v
}

function handleCustomRecharge() {
  if (!customValid.value)
    return
  if (!user.value) {
    navigateTo('/login?redirect=/wallet')
    return
  }
  recharge.selectCustom(customCoin.value as number)
  showModal.value = true
}

// 流水
const transactions = ref<CoinTransaction[]>([])
const txLoading = ref(false)
const nextSkip = ref<number | null>(0)
const hasMore = computed(() => nextSkip.value !== null)

function transactionTitle(tx: CoinTransaction): string {
  const source = tx.meta?.source
  if (source === 'ai_point_exchange')
    return '兑换 AI 点数'
  const rewardName = typeof tx.meta?.rewardName === 'string' ? tx.meta.rewardName : ''
  if (source === 'admin_reward' && rewardName)
    return rewardName
  if (source === 'admin_reward_correction' && rewardName)
    return `${rewardName}纠正`
  return COIN_TX_TYPE_NAMES[tx.type]
}

async function loadTransactions(reset = false) {
  if (txLoading.value)
    return
  if (reset) {
    transactions.value = []
    nextSkip.value = 0
  }
  if (nextSkip.value === null)
    return
  txLoading.value = true
  try {
    const { items, nextSkip: ns } = await coin.listTransactions({ skip: nextSkip.value, limit: 20 })
    transactions.value.push(...items)
    nextSkip.value = ns
  }
  finally {
    txLoading.value = false
  }
}

// 奖励历史（云币 + 会员统一来源）
const rewards = ref<RewardHistoryItem[]>([])
const rewardLoading = ref(false)
const rewardRestricted = shallowRef(false)
const rewardError = shallowRef('')
const rewardNextSkip = ref<number | null>(0)
const rewardHasMore = computed(() => rewardNextSkip.value !== null)

async function loadRewards(reset = false) {
  if (rewardLoading.value)
    return
  if (reset) {
    rewards.value = []
    rewardNextSkip.value = 0
    rewardRestricted.value = false
  }
  if (rewardNextSkip.value === null)
    return
  rewardLoading.value = true
  rewardError.value = ''
  const requestedUserId = user.value?.id
  try {
    const { items, nextSkip, restricted } = await coin.listRewardHistory({ skip: rewardNextSkip.value, limit: 20 })
    if (user.value?.id !== requestedUserId)
      return
    rewardRestricted.value = restricted === true
    rewards.value.push(...items)
    rewardNextSkip.value = nextSkip
  }
  catch {
    if (user.value?.id === requestedUserId)
      rewardError.value = '奖励历史暂时无法加载，请稍后重试。'
  }
  finally {
    rewardLoading.value = false
  }
}

// 订单历史
const orders = ref<OrderSummary[]>([])
const orderLoading = ref(false)
const orderNextSkip = ref<number | null>(0)
const orderHasMore = computed(() => orderNextSkip.value !== null)

async function loadOrders(reset = false) {
  if (orderLoading.value)
    return
  if (reset) {
    orders.value = []
    orderNextSkip.value = 0
  }
  if (orderNextSkip.value === null)
    return
  orderLoading.value = true
  try {
    const { items, nextSkip } = await coin.listOrders({ skip: orderNextSkip.value, limit: 10 })
    orders.value.push(...items)
    orderNextSkip.value = nextSkip
  }
  catch (err) {
    // 后端 listOrders 暂不可用时优雅降级为空，不拖垮整页
    console.warn('[wallet] listOrders failed:', err)
    orderNextSkip.value = null
  }
  finally {
    orderLoading.value = false
  }
}

const ORDER_STATUS: Record<string, { label: string, color: 'warning' | 'success' | 'neutral' | 'error' }> = {
  pending: { label: '待支付', color: 'warning' },
  paid: { label: '已支付', color: 'success' },
  failed: { label: '已失败', color: 'neutral' },
  refunded: { label: '已退款', color: 'error' },
  closed: { label: '已关闭', color: 'neutral' },
}
function orderStatusMeta(status: string) {
  return ORDER_STATUS[status] ?? { label: status, color: 'neutral' as const }
}

function orderTitle(o: OrderSummary): string {
  if (o.orderType === 'membership') {
    const cycle = o.billingCycle === 'month' ? '月付' : o.billingCycle === 'year' ? '年付' : ''
    return `${o.level ? `${o.level} ` : ''}会员${cycle ? ` · ${cycle}` : ''}`
  }
  if (o.orderType === 'recharge_coin')
    return `云币充值${o.coinAmount ? ` ${o.coinAmount} 云币` : ''}`
  return '订单'
}

function handleRecharge(packId: CoinPackId) {
  if (!user.value) {
    navigateTo('/login?redirect=/wallet')
    return
  }
  recharge.selectPack(packId)
  showModal.value = true
}

function handleConfirm() {
  recharge.createOrder()
}

function handleClose() {
  showModal.value = false
  const wasSuccess = recharge.phase.value === 'success'
  recharge.reset()
  if (wasSuccess) {
    coin.refresh()
    loadTransactions(true)
  }
}

/** 明细行依次浮起：按每页 20 条错开，「加载更多」的新行也从头错开，延迟封顶 */
function rowStagger(index: number): number {
  return Math.min(index % 20, 8) * 0.5
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatExpire(ts: number | null): string {
  if (!ts)
    return '—'
  return new Date(ts).toLocaleDateString('zh-CN')
}

/** 会员剩余天数（向上取整）；非会员返回 null */
const memberDaysLeft = computed(() => {
  const expireAt = coin.membership.value?.expireAt
  if (!coin.isMember.value || !expireAt)
    return null
  return Math.max(0, Math.ceil((expireAt - Date.now()) / (24 * 60 * 60 * 1000)))
})
/** 剩余进度条：超过一个月按年付满格计，否则按月付 */
const memberMeter = computed(() => {
  const days = memberDaysLeft.value
  if (days == null)
    return 0
  return Math.min(1, Math.max(0.04, days / (days > 31 ? 366 : 31)))
})
/** 会员即将到期（7 天内）—— 触发主动续费提醒 */
const memberExpiringSoon = computed(() => memberDaysLeft.value != null && memberDaysLeft.value <= 7)

let isMounted = true
onBeforeUnmount(() => {
  isMounted = false
})

onMounted(async () => {
  const requestedUserId = user.value?.id
  if (requestedUserId) {
    // 并行发起对账与首屏读取，避免对账接口阻塞余额和明细首屏渲染；
    // 若对账确有补发入账，等待首屏批次结束后回刷余额、流水和订单。
    const initialLoad = Promise.all([
      coin.refresh(),
      loadTransactions(true),
      loadOrders(true),
      loadRewards(true),
    ])
    void coin.reconcileOrders()
      .then(async ({ paid }) => {
        if (paid > 0 && isMounted && user.value?.id === requestedUserId) {
          useAppToast().add({ title: '已为你补发到账', description: `${paid} 笔支付已确认入账`, color: 'success' })
          await initialLoad
          if (isMounted && user.value?.id === requestedUserId)
            await Promise.all([coin.refresh({ force: true }), loadTransactions(true), loadOrders(true)])
        }
      })
      .catch(() => {})
    await initialLoad
  }
  // H5 跳转回来后恢复充值结果
  const resumed = recharge.resumePending()
  if (resumed)
    showModal.value = true
})
</script>

<template>
  <AppContainer class="py-8 sm:py-10 space-y-8">
    <SubpageHero
      title="我的钱包"
      :description="activeAsset === 'coin' ? '管理你的云币余额、充值与消费记录' : '管理 AI 点数，用云币为创作补充能量'"
    />

    <ToggleGroup
      v-if="user"
      v-model="activeAsset"
      type="single"
      class="ylf-soft-panel ylf-rise grid w-full max-w-sm grid-cols-2 rounded-xl p-1"
      style="--i: 1"
      aria-label="选择钱包资产"
    >
      <ToggleGroupItem value="coin" class="w-full rounded-lg" data-testid="wallet-asset-coin">
        <Icon name="i-lucide-coins" class="size-4" />
        云币
      </ToggleGroupItem>
      <ToggleGroupItem value="ai-points" class="w-full rounded-lg" data-testid="wallet-asset-ai-points">
        <Icon name="i-lucide-sparkles" class="size-4" />
        AI 点数
      </ToggleGroupItem>
    </ToggleGroup>

    <!-- 未登录 -->
    <div
      v-if="!user"
      class="ylf-empty-state ylf-rise rounded-2xl px-6 py-12 text-center space-y-4"
      style="--i: 1"
    >
      <div class="ylf-icon-tile ylf-bob mx-auto flex size-14 items-center justify-center rounded-2xl">
        <Icon name="i-lucide-wallet" class="size-7" />
      </div>
      <p class="text-muted">
        {{ activeAsset === 'ai-points' ? '登录后查看 AI 点数，并使用云币兑换' : '登录后查看云币余额与充值记录' }}
      </p>
      <AppButton :to="{ path: '/login', query: { redirect: activeAsset === 'ai-points' ? '/wallet?asset=ai-points' : '/wallet' } }" size="lg">
        去登录
      </AppButton>
    </div>

    <template v-else-if="activeAsset === 'coin'">
      <!-- 余额 + 会员状态 -->
      <div class="grid gap-4 sm:grid-cols-2">
        <!-- 余额：共享品牌色主卡 -->
        <div class="ylf-brand-bg ylf-shine ylf-rise relative overflow-hidden rounded-2xl p-6 shadow-lg shadow-primary/20" style="--i: 2">
          <Icon
            name="i-lucide-coins"
            class="wallet-coin-float ylf-bob pointer-events-none absolute -right-4 -bottom-4 size-32 opacity-15"
          />
          <p class="text-sm/relaxed">
            云币余额
          </p>
          <div class="mt-2 flex items-end gap-2">
            <AppCountUp :value="coin.balance.value" class="text-5xl font-extrabold leading-none" />
            <span class="pb-1">云币</span>
          </div>
          <p class="mt-3 text-xs">
            ≈ <AppCountUp :value="coin.balance.value * COIN_RATE_FEN" :format="formatPrice" /> · 100 云币 = 10 元
          </p>
        </div>

        <!-- 会员状态：已开通是一小片晴空 + 剩余天数，未开通是被云遮住的邀请 -->
        <div
          class="wallet-member ylf-rise relative flex flex-col justify-between overflow-hidden rounded-2xl p-6"
          style="--i: 3"
          :class="coin.isMember.value ? 'wallet-member--active' : 'ylf-surface'"
        >
          <YlfCuteCloud
            shape="long"
            class="wallet-member__cloud pointer-events-none absolute"
            :style="{ width: '9.5rem', right: '-1.75rem', top: coin.isMember.value ? '0.5rem' : '-0.75rem' }"
          />
          <div class="relative space-y-2">
            <p class="text-sm text-muted">
              云乐坊会员
            </p>
            <div class="flex flex-wrap items-center gap-2">
              <span
                class="flex size-9 items-center justify-center rounded-xl"
                :class="coin.isMember.value ? 'ylf-member-mark' : 'bg-elevated text-muted'"
              >
                <Icon name="i-lucide-cloud" class="size-5" />
              </span>
              <span class="text-lg font-semibold">
                {{ coin.isMember.value ? '会员有效' : '未开通' }}
              </span>
              <AppBadge
                v-if="coin.isMember.value"
                :color="memberExpiringSoon ? 'warning' : 'primary'"
                variant="subtle"
                :icon="memberExpiringSoon ? 'i-lucide-clock-alert' : undefined"
              >
                {{ memberExpiringSoon ? `${memberDaysLeft} 天后到期` : `至 ${formatExpire(coin.membership.value?.expireAt ?? null)}` }}
              </AppBadge>
            </div>
            <div v-if="memberDaysLeft !== null" class="pt-1">
              <div class="flex items-baseline justify-between text-xs text-muted">
                <span>剩余晴空</span>
                <span><b class="text-base font-semibold text-highlighted tabular-nums">{{ memberDaysLeft }}</b> 天</span>
              </div>
              <div class="wallet-member__meter mt-1.5" :class="{ 'is-low': memberExpiringSoon }">
                <span :style="{ width: `${memberMeter * 100}%` }" />
              </div>
            </div>
            <p v-if="memberExpiringSoon" class="text-xs text-warning">
              会员即将到期，续费以免权益中断
            </p>
            <p v-else-if="!coin.isMember.value" class="text-xs/relaxed text-muted">
              跨应用通用、数据同步，部分功能免扣云币
            </p>
          </div>
          <div class="relative pt-4">
            <AppButton
              to="/pricing"
              size="sm"
              :variant="coin.isMember.value && !memberExpiringSoon ? 'outline' : 'solid'"
              :color="coin.isMember.value && !memberExpiringSoon ? 'neutral' : 'primary'"
              :trailing-icon="coin.isMember.value && !memberExpiringSoon ? undefined : 'i-lucide-arrow-right'"
            >
              {{ coin.isMember.value ? '续费会员' : '开通会员' }}
            </AppButton>
          </div>
        </div>
      </div>

      <!-- 每日登录奖励：连续签到日历（登录后自动领取，日历为状态展示 + 手动兜底） -->
      <SignInCalendar class="ylf-rise" style="--i: 4" />

      <!-- 运营奖励来源 -->
      <section v-if="rewards.length || rewardLoading || rewardRestricted || rewardError" class="ylf-rise space-y-4" style="--i: 5">
        <h2 class="text-lg font-semibold">
          奖励记录
        </h2>
        <TestAccountNotice v-if="rewardRestricted" feature="reward-history" />
        <div v-else-if="rewardError" class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-default p-4" role="alert">
          <p class="text-sm text-error">
            {{ rewardError }}
          </p>
          <AppButton variant="outline" color="neutral" size="sm" :loading="rewardLoading" @click="loadRewards()">
            重试
          </AppButton>
        </div>
        <WalletRowsSkeleton v-else-if="rewards.length === 0" :rows="2" label="正在加载奖励记录" />
        <div v-else class="ylf-surface divide-y divide-default overflow-hidden rounded-2xl">
          <div
            v-for="(reward, i) in rewards"
            :key="reward.grantId"
            class="ylf-rise flex items-center justify-between gap-3 px-4 py-3"
            :style="{ '--i': rowStagger(i) }"
          >
            <div class="flex min-w-0 items-center gap-3">
              <span class="ylf-member-mark flex size-9 shrink-0 items-center justify-center rounded-xl">
                <Icon name="i-lucide-gift" class="size-4" />
              </span>
              <div class="min-w-0 space-y-0.5">
                <div class="flex items-center gap-2">
                  <span class="truncate font-medium">{{ reward.rewardName }}</span>
                  <AppBadge v-if="reward.status !== 'completed'" color="warning" variant="subtle" size="sm">
                    {{ reward.status === 'corrected' ? '已纠正' : '纠正待复核' }}
                  </AppBadge>
                </div>
                <div class="text-xs text-muted">
                  {{ formatDate(reward.creditedAt) }}
                </div>
              </div>
            </div>
            <div class="shrink-0 text-right text-sm">
              <div v-if="reward.coinAmount" class="font-medium text-success">
                +{{ reward.coinAmount }} 云币
              </div>
              <div v-if="reward.membershipDays" class="font-medium text-primary">
                会员 +{{ reward.membershipDays }} 天
              </div>
            </div>
          </div>
        </div>
        <div v-if="!rewardRestricted && !rewardError && rewardHasMore" class="text-center">
          <AppButton variant="outline" color="neutral" size="sm" :loading="rewardLoading" @click="loadRewards()">
            加载更多
          </AppButton>
        </div>
      </section>

      <!-- 充值 -->
      <section class="ylf-rise space-y-4" style="--i: 6">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-lg font-semibold">
            云币充值
          </h2>
          <YlfEyebrow label="💰 100 云币 = 10 元" />
        </div>

        <!-- 预设充值包 -->
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Button
            v-for="pack in packs"
            :key="pack.id"
            type="button"
            variant="outline"
            class="ylf-interactive-card wallet-pack relative h-auto flex-col rounded-2xl p-4 text-center"
            :class="pack.popular ? 'ring-2 ring-primary/50' : ''"
            @click="handleRecharge(pack.id)"
          >
            <AppBadge
              v-if="pack.popular"
              label="🔥 推荐"
              color="primary"
              variant="solid"
              size="xs"
              class="wallet-pack__badge absolute -top-2 left-1/2 -translate-x-1/2"
            />
            <div class="space-y-1 py-2">
              <Icon name="i-lucide-coins" class="wallet-pack__coin mx-auto size-7 text-primary" />
              <div class="text-2xl font-extrabold tabular-nums">
                {{ pack.coin }}
              </div>
              <div class="text-xs text-muted">
                云币
              </div>
              <div class="pt-1 font-semibold text-primary">
                {{ formatPrice(pack.amount) }}
              </div>
            </div>
          </Button>
        </div>

        <!-- 自定义额度 -->
        <div class="ylf-soft-panel rounded-2xl p-4 sm:p-5 space-y-4">
          <div class="flex items-center gap-2">
            <Icon name="i-lucide-sliders-horizontal" class="size-4 text-primary" />
            <label for="wallet-custom-coin" class="text-sm font-medium text-highlighted">
              自定义充值额度
            </label>
          </div>

          <div class="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div class="flex-1 space-y-2">
              <AppInput
                id="wallet-custom-coin"
                v-model.number="customCoin"
                name="customCoin"
                type="number"
                :min="COIN_CUSTOM_MIN"
                :max="COIN_CUSTOM_MAX"
                placeholder="输入云币数量"
                size="lg"
                icon="i-lucide-coins"
                class="w-full"
                :ui="{ trailing: 'pe-3' }"
              >
                <template #trailing>
                  <span class="text-sm text-muted">云币</span>
                </template>
              </AppInput>

              <div class="flex flex-wrap gap-2">
                <AppButton
                  v-for="opt in quickAddOptions"
                  :key="opt"
                  size="xs"
                  variant="soft"
                  color="neutral"
                  @click="quickFill(opt)"
                >
                  +{{ opt }}
                </AppButton>
              </div>

              <p v-if="customError" class="text-xs text-error">
                {{ customError }}
              </p>
              <p v-else class="text-xs text-muted">
                可充值 {{ COIN_CUSTOM_MIN }} ~ {{ COIN_CUSTOM_MAX.toLocaleString() }} 云币
              </p>
            </div>

            <div class="flex items-center justify-between gap-4 sm:flex-col sm:items-end sm:justify-start sm:text-right">
              <div>
                <div class="text-xs text-muted">
                  应付金额
                </div>
                <AppCountUp :value="customPrice" :format="formatPrice" :duration="520" class="block text-2xl font-bold text-primary" />
              </div>
              <AppButton
                size="lg"
                :disabled="!customValid"
                trailing-icon="i-lucide-arrow-right"
                @click="handleCustomRecharge"
              >
                立即充值
              </AppButton>
            </div>
          </div>
        </div>

        <p class="text-xs text-muted">
          云币为平台虚拟消费凭证，不可提现、不可转账。
        </p>
      </section>

      <!-- 流水 -->
      <section class="ylf-rise space-y-4" style="--i: 7">
        <h2 class="text-lg font-semibold">
          云币明细
        </h2>

        <div v-if="transactions.length === 0 && !txLoading" class="ylf-empty-state rounded-2xl py-12 text-center text-muted">
          <span class="ylf-empty-cloud ylf-bob" aria-hidden="true">
            <Icon name="i-lucide-receipt-text" class="size-6" />
          </span>
          <p>暂无记录</p>
        </div>

        <WalletRowsSkeleton v-else-if="transactions.length === 0" label="正在加载云币明细" />

        <div v-else class="ylf-surface divide-y divide-default overflow-hidden rounded-2xl">
          <div
            v-for="(tx, i) in transactions"
            :key="tx._id"
            class="ylf-rise flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-elevated/60"
            :style="{ '--i': rowStagger(i) }"
          >
            <div class="flex min-w-0 items-center gap-3">
              <span
                class="flex size-9 shrink-0 items-center justify-center rounded-xl"
                :class="tx.amount >= 0 ? 'bg-success/12 text-success' : 'bg-elevated text-dimmed'"
              >
                <Icon :name="tx.amount >= 0 ? 'i-lucide-arrow-down-left' : 'i-lucide-arrow-up-right'" class="size-4" />
              </span>
              <div class="min-w-0 space-y-0.5">
                <div class="flex items-center gap-2">
                  <span class="font-medium">{{ transactionTitle(tx) }}</span>
                  <AppBadge v-if="tx.appId" color="neutral" variant="subtle" size="sm">
                    {{ tx.appId }}
                  </AppBadge>
                </div>
                <div class="text-xs text-muted">
                  {{ formatDate(tx.createdAt) }}
                </div>
              </div>
            </div>
            <div class="text-right">
              <div
                class="font-semibold tabular-nums"
                :class="tx.amount >= 0 ? 'text-success' : 'text-highlighted'"
              >
                {{ tx.amount >= 0 ? '+' : '' }}{{ tx.amount }}
              </div>
              <div class="text-xs text-muted">
                余额 {{ tx.balanceAfter }}
              </div>
            </div>
          </div>
        </div>

        <div v-if="hasMore" class="text-center">
          <AppButton
            variant="outline"
            color="neutral"
            size="sm"
            :loading="txLoading"
            @click="loadTransactions()"
          >
            加载更多
          </AppButton>
        </div>
      </section>

      <!-- 订单历史 -->
      <section class="ylf-rise space-y-4" style="--i: 8">
        <h2 class="text-lg font-semibold">
          订单历史
        </h2>

        <div v-if="orders.length === 0 && !orderLoading" class="ylf-empty-state rounded-2xl py-12 text-center text-muted">
          <span class="ylf-empty-cloud ylf-bob" aria-hidden="true">
            <Icon name="i-lucide-scroll-text" class="size-6" />
          </span>
          <p>暂无订单</p>
        </div>

        <WalletRowsSkeleton v-else-if="orders.length === 0" :rows="2" label="正在加载订单历史" />

        <div v-else class="ylf-surface divide-y divide-default overflow-hidden rounded-2xl">
          <div
            v-for="(order, i) in orders"
            :key="order.id"
            class="ylf-rise flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-elevated/60"
            :style="{ '--i': rowStagger(i) }"
          >
            <div class="flex min-w-0 items-center gap-3">
              <span
                class="flex size-9 shrink-0 items-center justify-center rounded-xl"
                :class="order.orderType === 'membership' ? 'ylf-member-mark' : 'bg-elevated text-dimmed'"
              >
                <Icon :name="order.orderType === 'membership' ? 'i-lucide-crown' : 'i-lucide-coins'" class="size-4" />
              </span>
              <div class="min-w-0 space-y-0.5">
                <div class="flex items-center gap-2">
                  <span class="truncate font-medium">{{ orderTitle(order) }}</span>
                  <AppBadge :color="orderStatusMeta(order.status).color" variant="subtle" size="sm" class="shrink-0">
                    {{ orderStatusMeta(order.status).label }}
                  </AppBadge>
                </div>
                <div class="text-xs text-muted">
                  {{ formatDate(order.createdAt) }}
                </div>
              </div>
            </div>
            <div class="shrink-0 text-right font-semibold tabular-nums">
              {{ order.payType === 'google_play' ? 'Google Play' : formatPrice(order.amount) }}
            </div>
          </div>
        </div>

        <div v-if="orderHasMore" class="text-center">
          <AppButton
            variant="outline"
            color="neutral"
            size="sm"
            :loading="orderLoading"
            @click="loadOrders()"
          >
            加载更多
          </AppButton>
        </div>
      </section>

      <!-- 应用支持榜 -->
      <LazyAppTipLeaderboard :limit="10" class="ylf-rise" style="--i: 9" />
    </template>

    <LazyWalletAiPointsPanel v-else class="ylf-rise" style="--i: 2" @exchanged="loadTransactions(true)" />

    <!-- 充值弹窗 -->
    <LazyCoinRechargeModal
      v-if="activeAsset === 'coin' && showModal"
      v-model:open="showModal"
      :coin="recharge.selectedCoin.value"
      :price="recharge.selectedPrice.value"
      :phase="recharge.phase.value"
      :loading="recharge.loading.value"
      :error-message="recharge.errorMessage.value"
      :code-url="recharge.currentOrder.value?.codeUrl"
      @confirm="handleConfirm"
      @close="handleClose"
    />
  </AppContainer>
</template>

<style scoped>
/* 充值档位：悬停微微浮起、硬币翻个面，按下由 spring 回弹。 */
.wallet-pack {
  transition:
    background-color 180ms ease,
    border-color 180ms ease,
    color 180ms ease,
    translate var(--ylf-duration-slow) var(--ylf-ease-spring),
    scale var(--ylf-duration-slow) var(--ylf-ease-spring);
}

.wallet-pack:hover {
  translate: 0 -2px;
}

.wallet-pack:active {
  scale: var(--ylf-press-scale);
  transition-duration: var(--ylf-duration-press);
}

.wallet-pack__coin {
  transition: rotate 720ms var(--ylf-ease-spring);
}

.wallet-pack:hover .wallet-pack__coin {
  rotate: y 1turn;
}

/* 推荐角标：每隔几秒轻轻摆一下，提示但不打扰 */
.wallet-pack__badge {
  animation: wallet-badge-nudge 3.6s var(--ylf-ease-standard) 1.4s infinite;
}

@keyframes wallet-badge-nudge {
  0%,
  86%,
  100% {
    rotate: 0deg;
  }
  90% {
    rotate: -6deg;
  }
  94% {
    rotate: 5deg;
  }
}

/* 会员卡：已开通铺一层很淡的晴空，右上一朵云 */
.wallet-member--active {
  background:
    radial-gradient(80% 70% at 100% 0%, color-mix(in srgb, #7dd3fc 28%, transparent), transparent 70%),
    linear-gradient(
      140deg,
      color-mix(in srgb, #2563eb 8%, var(--ylf-surface)),
      color-mix(in srgb, #f4516a 8%, var(--ylf-surface))
    );
  border: 1px solid color-mix(in srgb, #38bdf8 32%, transparent);
}

.dark .wallet-member--active {
  background:
    radial-gradient(80% 70% at 100% 0%, color-mix(in srgb, #818cf8 24%, transparent), transparent 70%),
    linear-gradient(
      140deg,
      color-mix(in srgb, #3b82f6 14%, var(--ylf-surface)),
      color-mix(in srgb, #ec4899 12%, var(--ylf-surface))
    );
  border-color: color-mix(in srgb, #8b5cf6 36%, transparent);
}

.wallet-member__cloud {
  opacity: 0.9;
  transition: translate 900ms var(--ylf-ease-spring);
}

.wallet-member:not(.wallet-member--active) .wallet-member__cloud {
  opacity: 0.55;
}

.wallet-member:hover .wallet-member__cloud {
  translate: -10px 0;
}

.wallet-member__meter {
  height: 6px;
  overflow: hidden;
  border-radius: 999px;
  background: color-mix(in srgb, var(--ui-primary) 12%, var(--ylf-surface));
}

.wallet-member__meter > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--ylf-gradient-brand);
  transform-origin: left;
  animation: wallet-meter-fill 1s var(--ylf-ease-spring) 0.4s backwards;
}

.wallet-member__meter.is-low > span {
  background: var(--ylf-gradient-member);
}

@keyframes wallet-meter-fill {
  from {
    transform: scaleX(0);
  }
}

/* 余额卡底纹硬币：慢慢飘，略带倾斜 */
.wallet-coin-float {
  --rot: -12deg;
  animation-duration: 7s;
}

@media (prefers-reduced-motion: reduce) {
  .wallet-pack,
  .wallet-pack__coin {
    transition: none;
  }

  .wallet-pack:hover {
    translate: none;
  }

  .wallet-pack:hover .wallet-pack__coin {
    rotate: none;
  }

  .wallet-pack__badge,
  .wallet-member__meter > span {
    animation: none;
  }

  .wallet-member__cloud {
    transition: none;
  }
}
</style>
