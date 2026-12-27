<script setup lang="ts">
/**
 * 应用「投币」按钮 + 支持者标识。
 *
 * 1 云币/次，每应用每日上限 2 次。投币计入应用热度（支持榜），
 * 首次投币成为该应用「支持者」。给自己的应用不可投币。
 */
import type { AppSupport } from '~/composables/useAppTips'
import type { AppRecord } from '~/types/app'
import { getAppDetailPath } from '~/utils/appRoutes'

const props = withDefaults(defineProps<{
  app: Pick<AppRecord, '_id' | 'slug' | 'name'> & Partial<Pick<AppRecord, 'ownerId' | 'ownerUid' | 'ownerLogin' | 'marketShortName'>>
  size?: 'sm' | 'md' | 'lg'
  block?: boolean
  hideStats?: boolean
  variant?: 'outline' | 'ghost'
  showCount?: boolean
}>(), {
  size: 'md',
  block: false,
  hideStats: false,
  variant: 'outline',
  showCount: false,
})

const emit = defineEmits<{
  activate: []
  supportChange: [support: AppSupport | null]
  loadingChange: [loading: boolean]
}>()

const { user } = useTcbAuth()
const { getAppSupport, tip } = useAppTips()
const toast = useAppToast()

const support = ref<AppSupport | null>(null)
const loadingSupport = ref(false)
const submitting = ref(false)

const isOwner = computed(() => Boolean(user.value && user.value.id === (props.app.ownerUid || props.app.ownerId)))

const buttonLabel = computed(() => {
  if (!props.hideStats)
    return '投币'
  if (isOwner.value)
    return '这是你的应用'
  if (props.showCount)
    return '投币'
  return support.value?.tippedByMe ? '再投 1 云币' : '投币支持'
})

let loadVersion = 0
async function load() {
  const version = ++loadVersion
  loadingSupport.value = true
  emit('loadingChange', true)
  try {
    const nextSupport = await getAppSupport(props.app._id)
    if (version !== loadVersion)
      return
    support.value = nextSupport
    emit('supportChange', nextSupport)
  }
  finally {
    if (version === loadVersion) {
      loadingSupport.value = false
      emit('loadingChange', false)
    }
  }
}
onMounted(load)
watch([() => props.app._id, () => user.value?.id], () => {
  support.value = null
  emit('supportChange', null)
  void load()
})

async function handleTip() {
  if (submitting.value || isOwner.value)
    return
  emit('activate')
  if (!user.value) {
    navigateTo({ path: '/login', query: { redirect: getAppDetailPath(props.app) } })
    return
  }
  const uid = user.value.id
  const appId = props.app._id
  const current = () => user.value?.id === uid && props.app._id === appId
  submitting.value = true
  try {
    const res = await tip(appId)
    if (!current())
      return
    toast.add({
      title: '投币成功，热度 +1',
      description: res.isNewSupporter
        ? '你已成为该应用的支持者 🎉'
        : `今日还可为它投 ${res.remainingToday} 次`,
      icon: 'i-lucide-coins',
      color: 'success',
    })
    await load()
  }
  catch (err) {
    if (!current())
      return
    const msg = err instanceof Error ? err.message : ''
    const insufficient = msg.includes('余额不足')
    const capped = msg.includes('上限')
    toast.add({
      title: '投币未成功',
      description: insufficient ? '云币余额不足，每次投币需要 1 云币。' : capped ? '今天已达到该应用的投币上限。' : '暂时无法确认结果，请查看云币明细。',
      action: insufficient ? { label: '充值云币', href: '/wallet#coin-recharge' } : capped ? undefined : { label: '查看明细', href: '/wallet?view=history' },
      color: insufficient || capped ? 'warning' : 'error',
    })
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <AppButton
    v-if="hideStats"
    icon="i-lucide-coins"
    :size="size"
    :block="block"
    :color="support?.tippedByMe ? 'primary' : 'neutral'"
    :variant="support?.tippedByMe ? 'soft' : variant"
    :loading="submitting"
    :disabled="isOwner"
    title="每次使用 1 云币，每个应用每天最多支持 2 次"
    @click="handleTip"
  >
    {{ buttonLabel }}
    <span v-if="showCount && !isOwner && support && support.totalCoins > 0" class="tabular-nums opacity-70">· {{ support.totalCoins }}</span>
  </AppButton>

  <div v-else class="flex flex-wrap items-center gap-3">
    <AppButton
      icon="i-lucide-coins"
      :size="size"
      :block="block"
      :color="support?.tippedByMe ? 'primary' : 'neutral'"
      :variant="support?.tippedByMe ? 'soft' : variant"
      :loading="submitting"
      :disabled="isOwner"
      title="每次使用 1 云币，每个应用每天最多支持 2 次"
      @click="handleTip"
    >
      {{ buttonLabel }}
      <span v-if="support && support.totalCoins > 0" class="opacity-70">· {{ support.totalCoins }}</span>
    </AppButton>

    <span
      v-if="support?.tippedByMe"
      class="inline-flex items-center gap-1 text-xs text-primary font-medium"
    >
      <Icon name="i-lucide-heart-handshake" class="size-3.5" />
      支持者
    </span>
    <span v-if="support && support.supporterCount > 0" class="text-xs text-muted">
      {{ support.supporterCount }} 人支持
    </span>
    <span v-if="isOwner" class="text-xs text-muted">
      这是你的应用
    </span>
  </div>
</template>
