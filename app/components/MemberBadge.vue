<script setup lang="ts">
import MemberCloudMark from '~/components/MemberCloudMark.vue'

/** 昵称旁只取头像角标中的四芒星，独立展示时保留完整星云。 */
type MarkSize = 'xs' | 'sm' | 'md'
type MarkVariant = 'fill' | 'frost' | 'nickname' | 'soft'

const props = withDefaults(defineProps<{
  /** 独立徽标尺寸。昵称标签固定为 20px，设置页使用标准 AppBadge 尺寸。 */
  size?: MarkSize
  variant?: MarkVariant
  /** 到期时间戳（ms），传入则附带「至 …」 */
  expireAt?: number | null
  /** 文案，默认「会员」；传空串则只显示到期信息 */
  label?: string
  /** 窄屏紧凑模式：到期信息改为「剩 N 天」 */
  compact?: boolean
}>(), {
  size: 'sm',
  variant: 'fill',
  expireAt: null,
  label: '会员',
})

const SIZE: Record<MarkSize, string> = {
  xs: 'h-5 gap-1 ps-1 pe-1.5 text-xs',
  sm: 'h-6 gap-1 ps-1.5 pe-2.5 text-xs',
  md: 'h-7 gap-1.5 ps-2 pe-3 text-sm',
}

const isNickname = computed(() => props.variant === 'nickname')

function formatExpire(ts: number) {
  if (props.compact)
    return `剩 ${Math.max(1, Math.ceil((ts - Date.now()) / 86_400_000))} 天`
  return `至 ${new Date(ts).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })}`
}
</script>

<template>
  <AppBadge v-if="variant === 'soft'" tone="sun" icon="i-lucide-cloud">
    <span v-if="label">{{ label }}</span>
    <span v-if="expireAt">{{ label ? '· ' : '' }}{{ formatExpire(expireAt) }}</span>
  </AppBadge>
  <span
    v-else
    class="member-badge inline-flex shrink-0 items-center whitespace-nowrap rounded-full font-semibold leading-none"
    :class="[
      variant === 'frost' ? 'ylf-member-frost' : 'member-badge--fill',
      isNickname ? 'h-5 gap-0.75 ps-1.25 pe-1.5 text-xs' : SIZE[size],
    ]"
  >
    <MemberCloudMark
      :star-only="isNickname"
      :class="isNickname ? 'size-[0.8125rem]' : 'w-[1.42em]'"
    />
    <span v-if="label">{{ label }}</span>
    <span
      v-if="expireAt"
      class="font-medium"
      :class="{ 'opacity-85': label }"
    >{{ label ? '· ' : '' }}{{ formatExpire(expireAt) }}</span>
  </span>
</template>

<style scoped>
/* 细边平时蒙一层页面底色，悬停时沿边缘点亮云朵的渐变。 */
.member-badge--fill {
  color: var(--member-ink);
  border: 1px solid color-mix(in srgb, var(--ui-bg) var(--member-border-cover), transparent);
  background:
    var(--member-paper) padding-box,
    linear-gradient(115deg, var(--member-light), var(--member-mid), var(--member-base), var(--member-light)) border-box;
  background-size:
    auto,
    180% 100%;
}

.member-badge.ylf-member-frost {
  --member-outline: rgb(255 255 255 / 65%);
  pointer-events: auto;
}

@media (prefers-reduced-motion: no-preference) {
  .member-badge--fill {
    transition:
      background-position var(--ylf-duration-slow) var(--ylf-ease-standard),
      border-color var(--ylf-duration-normal) var(--ylf-ease-standard),
      box-shadow var(--ylf-duration-normal) var(--ylf-ease-standard);
  }
}
@media (hover: hover) {
  .member-badge--fill:hover,
  :is(a, button):is(:hover, :focus-visible, :has(:focus-visible)) .member-badge--fill {
    border-color: color-mix(in srgb, var(--ui-bg) var(--member-border-cover-hover), transparent);
    background-position:
      0 0,
      100% 0;
    box-shadow: 0 1px 5px -2px color-mix(in srgb, var(--member-base) 30%, transparent);
  }
}
</style>
