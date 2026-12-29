<script setup lang="ts">
import { Card } from '@/components/ui/card'

defineProps<{ as?: 'form' | 'div' }>()

defineSlots<{
  default: () => unknown
  alternate?: () => unknown
  actions?: () => unknown
}>()
</script>

<template>
  <component :is="as || 'div'" class="auth-pass w-full max-w-[26rem]">
    <Card
      class="auth-pass__paper ylf-liquid-surface ylf-liquid-surface--strong gap-0 border py-0 ring-0 sm:text-[0.9375rem]"
      :class="{ 'auth-pass__paper--stub': $slots.alternate || $slots.actions, 'auth-pass__paper--actions': $slots.actions }"
    >
      <div class="mx-4 flex items-center justify-between gap-2 border-b border-border/60 py-2 sm:mx-6 sm:py-3">
        <NuxtLink to="/" class="inline-flex min-h-11 items-center gap-2 font-medium text-foreground" aria-label="云乐坊账号，返回首页">
          <YlfLogo class="h-5 w-7 text-primary" aria-hidden="true" />
          云乐坊账号
        </NuxtLink>
        <svg class="auth-pass__flight" viewBox="0 0 82 36" fill="none" aria-hidden="true" focusable="false">
          <path d="M1 29C20 41 36 15 23 15C11 15 22 43 59 19" stroke="currentColor" stroke-dasharray="2.5 3.5" stroke-linecap="round" />
          <g class="auth-pass__plane">
            <PaperPlane x="51" y="4" width="28" height="19" />
          </g>
        </svg>
      </div>

      <div class="px-4 pt-5 sm:px-6 sm:pt-6" :class="$slots.actions ? 'pb-4' : 'pb-6'">
        <slot />
      </div>

      <div v-if="$slots.alternate" class="auth-pass__stub flex flex-wrap items-center justify-between gap-x-2 px-4 text-muted sm:px-6">
        <slot name="alternate" />
      </div>
      <div v-else-if="$slots.actions" class="auth-pass__stub grid auto-cols-fr grid-flow-col items-center gap-3 px-4 sm:px-6">
        <slot name="actions" />
      </div>
    </Card>
  </component>
</template>

<style scoped>
.auth-pass {
  --stub: 3.5rem;
  filter: drop-shadow(0 4px 12px rgb(26 66 112 / 9%));
}

.dark .auth-pass {
  filter: drop-shadow(0 6px 14px rgb(0 0 0 / 20%));
}

.auth-pass__paper {
  box-shadow: none;
}

/* 票根的高度只取决于操作区，正文、设备名和权限列表可自由换行。 */
.auth-pass__paper--actions {
  --stub: 4.75rem;
}

@media (min-width: 640px) {
  .auth-pass__paper--actions {
    --stub: 5rem;
  }
}

.auth-pass__paper--stub {
  mask:
    radial-gradient(circle 6px at left calc(100% - var(--stub)), transparent 92%, #000 108%) left / 51% 100% no-repeat,
    radial-gradient(circle 6px at right calc(100% - var(--stub)), transparent 92%, #000 108%) right / 51% 100% no-repeat;
}

.auth-pass__stub {
  min-height: var(--stub);
  border-top: 1px dashed color-mix(in srgb, var(--ylf-c-brand) 20%, var(--ui-border));
}

.auth-pass__flight {
  --plane-paper: #8cc7ff;
  --plane-wing: #a6d2ff;
  --plane-fold: #3c91ee;
  --plane-shadow: #246fc7;
  --plane-stripe: transparent;
  width: 4.75rem;
  color: color-mix(in srgb, var(--ylf-c-brand) 45%, transparent);
}

.auth-pass :deep(:is(a, button):focus-visible) {
  outline: 2px solid var(--ylf-c-brand);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: no-preference) {
  .auth-pass__flight > path {
    transition: stroke-dashoffset 520ms ease-out;
  }

  .auth-pass__plane {
    transform-origin: 60px 15px;
    transition: transform 360ms var(--ylf-ease-spring);
  }

  .auth-pass :deep(.auth-pass__action svg) {
    transition: transform 240ms var(--ylf-ease-standard);
  }

  .auth-pass:has(.auth-pass__action:enabled:is(:hover, :focus-visible)) .auth-pass__flight > path {
    stroke-dashoffset: -12;
  }

  .auth-pass:has(.auth-pass__action:enabled:is(:hover, :focus-visible)) .auth-pass__plane {
    transform: translate(2px, -1px) rotate(-7deg);
  }

  .auth-pass :deep(.auth-pass__action:is(:hover, :focus-visible) svg) {
    transform: translateX(2px);
  }

  .auth-pass:has(.auth-pass__action[aria-busy='true']) .auth-pass__plane {
    transform: translate(36px, -18px);
    transition: transform 360ms ease-in;
  }
}
</style>
