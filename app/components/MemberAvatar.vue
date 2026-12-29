<script setup lang="ts">
import type { CloudAchievement } from '~/types/cloud-achievements'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import AchievementCloud from '~/components/achievements/AchievementCloud.vue'
import MemberCloudMark from '~/components/MemberCloudMark.vue'
import { defaultAvatarGradient } from '~/utils/avatar'

/**
 * 带会员角标的头像。
 *
 * 会员用户的头像右下角叠加随明暗主题切换的星云角标，
 * 导航栏、用户菜单、个人中心统一复用，让会员身份一眼可见。
 */
type AvatarSize = '3xs' | '2xs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl'

const props = withDefaults(defineProps<{
  /** 头像所属者的 ID，默认小云配色随账号保持稳定。 */
  userId?: string | null
  src?: string | null
  alt?: string
  size?: AvatarSize
  isMember?: boolean
  /** Explicit owner cosmetic; never inferred from the viewer's account. */
  equippedCloud?: CloudAchievement | null
  /** 角标描边色，应与所在背景一致（默认页面背景） */
  ringClass?: string
}>(), {
  size: 'md',
  isMember: false,
  ringClass: 'ring-(color:--ui-bg)',
})

const resolvedSrc = useAvatarUrl(() => props.src)
const AVATAR: Record<AvatarSize, string> = {
  '3xs': '1.25rem',
  '2xs': '1.5rem',
  'xs': '1.75rem',
  'sm': '2rem',
  'md': '2.25rem',
  'lg': '2.5rem',
  'xl': '3rem',
  '2xl': '4rem',
  '3xl': '5rem',
}

const visibleCloud = computed(() => props.equippedCloud?.unlockedAt != null ? props.equippedCloud : null)
</script>

<template>
  <div
    class="member-avatar relative inline-flex shrink-0"
    :class="{ 'member-avatar--cloud': visibleCloud }"
    :data-member="isMember || undefined"
    :style="{ '--avatar-base-size': AVATAR[size] }"
  >
    <span class="member-avatar__frame relative inline-flex">
      <Avatar :style="{ width: 'var(--avatar-render-size)', height: 'var(--avatar-render-size)' }">
        <AvatarImage
          v-if="resolvedSrc"
          :src="resolvedSrc"
          :alt="alt || ''"
        />
        <AvatarFallback
          class="member-avatar__fallback"
          role="img"
          :aria-label="alt || '小云默认头像'"
          :style="{ backgroundImage: defaultAvatarGradient(userId || alt) }"
        />
      </Avatar>
      <span
        v-if="isMember"
        class="member-avatar__mark absolute rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        :class="ringClass"
        title="云乐坊会员"
        aria-label="云乐坊会员"
        role="img"
        tabindex="0"
      >
        <MemberCloudMark class="size-full" />
      </span>
    </span>
    <span
      v-if="visibleCloud"
      class="member-avatar__cloud"
      role="img"
      :title="`佩戴云朵：${visibleCloud.name}`"
      :aria-label="`佩戴云朵：${visibleCloud.name}`"
      :data-cloud-effect="visibleCloud.effect"
    >
      <AchievementCloud :effect="visibleCloud.effect" />
    </span>
  </div>
</template>

<style scoped>
.member-avatar {
  --avatar-render-size: var(--avatar-size, var(--avatar-base-size));
}
.member-avatar--cloud {
  padding-inline-end: calc(var(--avatar-render-size) * 0.28);
}

/* 轮廓来自 YunLeFun/icons 的 assets/apps/bot/v1/bot-mark.svg（MIT）。
   保留小云 Bot 应用图标的镂空眼睛、比例与底部投影。 */
.member-avatar__fallback {
  /* 云朵底部较宽，48px 头像中只把白云和它的影子上提约 1px。 */
  --cloud-offset: -2.35%;
  position: relative;
}
.member-avatar__fallback::before,
.member-avatar__fallback::after {
  content: '';
  position: absolute;
  inset: 5.7%;
  translate: 0 var(--cloud-offset);
  mask: url('~/assets/icons/bot-mark.svg') center / contain no-repeat;
  background: white;
}
.member-avatar__fallback::before {
  translate: 0 calc(var(--cloud-offset) + 1.75%);
  background: rgb(0 33 94 / 18%);
}

.member-avatar[data-member] .member-avatar__frame::before {
  --rim: clamp(1px, var(--avatar-render-size) * 0.03, 2px);
  content: '';
  position: absolute;
  pointer-events: none;
  inset: calc(-1 * var(--rim));
  border-radius: 50%;
  background: conic-gradient(
    transparent,
    var(--member-light) 19%,
    var(--member-mid) 36%,
    var(--member-base) 56%,
    transparent 85%
  );
  mask: radial-gradient(closest-side, transparent calc(100% - var(--rim) - 0.5px), #000 calc(100% - var(--rim)));
  opacity: 0;
}
.member-avatar__mark {
  /* 沿右下 45° 贴住圆周，极小头像再向外让出云朵的眼睛。 */
  --mark-center: max(85%, 50% + 0.6rem);
  top: var(--mark-center);
  left: var(--mark-center);
  translate: -50% -50%;
  width: min(50%, max(0.75rem, 46%), 36% + 0.25rem, 2rem);
  aspect-ratio: 4 / 3;
  /* 让 ringClass 的颜色沿云朵轮廓描边。 */
  --member-outline: var(--tw-ring-color, var(--ui-bg));
  filter: drop-shadow(0 0.5px 0.8px color-mix(in srgb, var(--member-base) 19%, transparent));
}

/* 仅移动图形，保持指针命中区和键盘焦点框稳定。 */
@media (prefers-reduced-motion: no-preference) {
  .member-avatar__frame::before {
    transition:
      opacity var(--ylf-duration-normal) var(--ylf-ease-standard),
      transform var(--ylf-duration-slow) var(--ylf-ease-standard);
    transform: rotate(-75deg);
  }
}
@media (hover: hover) {
  .member-avatar[data-member]:is(:hover, :has(:focus-visible)),
  :is(a, button):is(:hover, :focus-visible) > .member-avatar[data-member] {
    .member-avatar__frame::before {
      opacity: 1;
      transform: rotate(0deg);
    }
  }
}

.member-avatar__cloud {
  position: absolute;
  z-index: 1;
  top: calc(var(--avatar-render-size) * -0.2);
  left: calc(var(--avatar-render-size) * 0.64);
  width: calc(var(--avatar-render-size) * 0.66);
  height: calc(var(--avatar-render-size) * 0.66);
  pointer-events: none;
}
.member-avatar__cloud :deep(.achievement-cloud) {
  min-height: 0;
}
</style>
