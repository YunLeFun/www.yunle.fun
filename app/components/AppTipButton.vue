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
  return support.value?.tippedByMe ? '再投 1 币' : '投币支持'
})

async function load() {
  loadingSupport.value = true
  emit('loadingChange', true)
  try {
    const nextSupport = await getAppSupport(props.app._id)
    support.value = nextSupport
    emit('supportChange', nextSupport)
  }
  finally {
    loadingSupport.value = false
    emit('loadingChange', false)
  }
}
onMounted(load)
watch(() => props.app._id, load)

async function handleTip() {
  if (submitting.value || isOwner.value)
    return
  if (!user.value) {
    navigateTo({ path: '/login', query: { redirect: getAppDetailPath(props.app) } })
    return
  }
  submitting.value = true
  try {
    const res = await tip(props.app._id)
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
    const msg = err instanceof Error ? err.message : '请稍后重试'
    toast.add({
      title: '投币未成功',
      description: msg,
      color: msg.includes('余额不足') || msg.includes('上限') ? 'warning' : 'error',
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
    title="投币只花云币、不花真金，每日最多支持 2 次"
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
      title="投币只花云币、不花真金，每日最多支持 2 次"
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
