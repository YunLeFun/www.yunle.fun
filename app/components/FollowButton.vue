<script setup lang="ts">
import type { FollowRelation } from '~/types/social'

const props = withDefaults(defineProps<{
  targetId: string
  /** 父级已查到的关系，传入可免重复请求 */
  relation?: FollowRelation | null
  size?: 'xs' | 'sm' | 'md' | 'lg'
}>(), { relation: null, size: 'md' })

const emit = defineEmits<{ (e: 'change', following: boolean): void }>()

const { user } = useTcbAuth()
const { getRelation, follow, unfollow } = useFollow()
const toast = useAppToast()
const route = useRoute()

const initial = { isFollowing: false, isFollowedBy: false }
const relation = shallowRef<FollowRelation>(props.relation ?? initial)
const submitting = ref(false)
const previewUnfollow = ref(false)
const justFollowed = ref(false)
const isSelf = computed(() => !!user.value && user.value.id === props.targetId)

// 登录态可能晚于应用资料恢复。切换账号或开发者后丢弃旧请求的结果。
let requestId = 0
if (import.meta.client) {
  watch([() => props.targetId, () => user.value?.id], async ([targetId, viewerId]) => {
    const id = ++requestId
    previewUnfollow.value = false
    justFollowed.value = false
    submitting.value = false
    relation.value = props.relation ?? initial
    if (props.relation || !targetId || !viewerId || isSelf.value)
      return
    const current = await getRelation(targetId)
    if (id === requestId && !props.relation)
      relation.value = current
  }, { immediate: true })
}
watch([() => props.relation?.isFollowing, () => props.relation?.isFollowedBy], () => {
  if (props.relation && !submitting.value)
    relation.value = props.relation
})

const label = computed(() => {
  if (submitting.value)
    return relation.value.isFollowing ? '关注中' : '取消中'
  if (!relation.value.isFollowing)
    return relation.value.isFollowedBy ? '回关' : '关注'
  if (previewUnfollow.value)
    return '取消关注'
  return relation.value.isFollowedBy ? '互相关注' : '已关注'
})

function onPointerEnter(event: PointerEvent) {
  // 只有再次移入时才提示取消，触屏轻点和关注成功的瞬间都保留结果。
  previewUnfollow.value = event.pointerType === 'mouse' && relation.value.isFollowing && !submitting.value
}

async function toggle() {
  if (submitting.value || isSelf.value)
    return
  if (!user.value) {
    navigateTo(authLink('/login', authReturnTarget(route)))
    return
  }
  const id = ++requestId
  const previous = relation.value
  const next = !previous.isFollowing
  previewUnfollow.value = false
  justFollowed.value = false
  submitting.value = true
  relation.value = { ...previous, isFollowing: next }
  emit('change', next)
  try {
    if (next)
      await follow(props.targetId)
    else
      await unfollow(props.targetId)
    if (id === requestId)
      justFollowed.value = next
  }
  catch (err) {
    if (id !== requestId)
      return
    relation.value = previous
    emit('change', !next)
    toast.add({
      title: next ? '关注失败' : '取关失败',
      description: err instanceof Error ? err.message : '请稍后重试',
      color: 'error',
    })
  }
  finally {
    if (id === requestId)
      submitting.value = false
  }
}
</script>

<template>
  <AppButton
    v-if="!isSelf"
    class="follow-button"
    color="neutral"
    variant="ghost"
    :size="size"
    :aria-disabled="submitting || undefined"
    :aria-busy="submitting || undefined"
    :aria-label="relation.isFollowing && !previewUnfollow && !submitting ? `${label}，点击取消关注` : undefined"
    :data-following="relation.isFollowing || undefined"
    :data-cancel="previewUnfollow || undefined"
    :data-success="justFollowed || undefined"
    @click="toggle"
    @pointerenter="onPointerEnter"
    @pointerleave="previewUnfollow = false"
  >
    <span class="follow-button__mark" aria-hidden="true">
      <span class="follow-button__cloud" />
      <svg
        class="follow-button__sign"
        :class="{ 'motion-safe:animate-spin': submitting }"
        viewBox="0 0 12 12" fill="none" stroke="currentColor"
        stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2"
      >
        <path v-if="submitting" d="M10 6a4 4 0 1 1-4-4" />
        <path v-else-if="previewUnfollow" d="M2 6h8" />
        <path v-else-if="relation.isFollowing" d="m1.5 6 3 3 6-6" />
        <path v-else d="M2 6h8M6 2v8" />
      </svg>
    </span>
    <span aria-live="polite">{{ label }}</span>
  </AppButton>
</template>

<style scoped>
.follow-button {
  /* 给最长的「互相关注」与「取消关注」留出空间，切换时不挤动开发者名称。 */
  width: 7.5em;
  padding-inline: 0.45em;
  gap: 0.4em;
  border-radius: var(--ylf-radius-pill);
  font-weight: 600;
  color: var(--ylf-c-text-on-accent);
  background-color: var(--ylf-c-brand);
  background-image: radial-gradient(ellipse 65% 135% at 12% -20%, rgb(118 247 255 / 55%), transparent);
  box-shadow:
    var(--ylf-liquid-pill-rim),
    0 3px 9px -4px color-mix(in srgb, var(--ylf-c-brand) 55%, transparent);
}

.follow-button[data-following] {
  background: var(--ylf-c-brand-soft);
  color: var(--ylf-c-brand);
  border-color: color-mix(in srgb, currentColor 20%, transparent);
  box-shadow: none;
}

.follow-button[data-cancel] {
  background: var(--ylf-status-danger-soft);
  color: var(--ylf-status-danger-text);
}

.follow-button[aria-busy] {
  pointer-events: auto;
  cursor: progress;
  opacity: 1;
}

.follow-button:focus-visible {
  outline: 2px solid var(--ylf-c-brand);
  outline-offset: 3px;
}

.follow-button__mark {
  position: relative;
  width: 1.9em;
  height: 1.65em;
  flex: none;
}

.follow-button__cloud {
  position: absolute;
  inset: -0.07em auto auto -0.16em;
  width: 1.9em;
  height: 1.9em;
  mask: url('@yunlefun/vue/components/avatar/bot-mark.svg') center / contain no-repeat;
  background: currentColor;
}

.follow-button__sign {
  position: absolute;
  top: -0.06em;
  right: -0.19em;
  width: 0.86em;
  height: 0.86em;
}

@media (pointer: coarse) {
  .follow-button {
    min-height: 2.75rem;
  }
}

@media (hover: hover) {
  .follow-button:not([data-following], [aria-busy]):hover {
    background-color: var(--ylf-c-brand-hover);
  }
}

@media (prefers-reduced-motion: no-preference) {
  .follow-button__cloud,
  .follow-button__sign {
    transition: transform var(--ylf-duration-normal) var(--ylf-ease-standard);
  }

  .follow-button[data-success] .follow-button__cloud {
    animation: follow-lift var(--ylf-duration-slow) var(--ylf-ease-standard);
  }

  .follow-button[data-success] .follow-button__sign {
    animation: follow-check var(--ylf-duration-slow) var(--ylf-ease-spring);
  }
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .follow-button:not([data-following], [aria-busy]):is(:hover, :focus-visible) .follow-button__cloud {
    transform: translate(-5%, -5%) rotate(-9deg);
  }

  .follow-button:not([data-following], [aria-busy]):is(:hover, :focus-visible) .follow-button__sign {
    transform: rotate(90deg) scale(1.14);
  }
}

@keyframes follow-lift {
  40% {
    transform: translateY(-15%) rotate(-8deg);
  }
}

@keyframes follow-check {
  from {
    transform: scale(0) rotate(-30deg);
  }
}
</style>
