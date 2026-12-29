<script setup lang="ts">
import { StarIcon } from '@lucide/vue'

withDefaults(defineProps<{
  presentation?: 'responsive' | 'labeled'
  layout?: 'row' | 'grid'
}>(), {
  presentation: 'responsive',
  layout: 'row',
})

const actions = [
  { label: '登录', to: '/login', icon: 'i-ri-login-box-line', variant: 'ghost' },
  { label: '注册', to: '/signup', icon: 'i-lucide-user-plus', variant: 'outline' },
]
</script>

<template>
  <div
    :class="layout === 'grid' && presentation === 'labeled'
      ? 'grid w-full grid-cols-2 gap-2.5'
      : 'flex items-center gap-2'"
  >
    <template v-for="action in actions" :key="action.to">
      <NuxtLink
        :to="action.to"
        data-slot="button"
        :data-variant="action.variant"
        data-size="default"
        class="auth-action shrink-0 items-center justify-center rounded-[12px] border text-sm font-medium whitespace-nowrap text-foreground transition-colors hover:bg-muted"
        :class="[
          action.variant === 'outline' ? 'auth-action--signup border-input' : 'auth-action--login border-transparent',
          presentation === 'labeled' ? 'inline-flex' : 'hidden lg:inline-flex',
          layout === 'grid' && presentation === 'labeled' ? 'h-11 w-full' : 'h-10',
        ]"
      >
        <span v-if="action.variant === 'ghost'" class="auth-action__flight" aria-hidden="true">
          <PaperPlane ink />
        </span>
        <span>{{ action.label }}</span>
        <span v-if="action.variant === 'outline'" class="auth-action__stub" aria-hidden="true">
          <StarIcon />
        </span>
      </NuxtLink>
      <NuxtLink
        :to="action.to"
        :aria-label="action.label"
        :title="action.label"
        data-slot="button"
        data-variant="ghost"
        data-size="icon-lg"
        class="auth-action size-11 shrink-0 items-center justify-center rounded-[12px] transition-colors hover:bg-muted"
        :class="presentation === 'labeled' ? 'hidden' : 'inline-flex lg:hidden'"
      >
        <Icon
          :name="action.icon"
          class="size-5"
          :class="action.variant === 'ghost' ? 'auth-action__arrival-icon' : 'auth-action__stamp-icon'"
          aria-hidden="true"
        />
      </NuxtLink>
    </template>
  </div>
</template>

<style scoped>
.auth-action:focus-visible {
  outline: 2px solid var(--ylf-c-brand);
  outline-offset: 2px;
}

.auth-action--login {
  padding: 0 0.75rem 0 0.5rem;
  gap: 0.375rem;
}

.auth-action__flight {
  position: relative;
  width: 1.5rem;
}

.auth-action__flight svg {
  width: 1.1875rem;
  margin-left: auto;
}

.auth-action__flight::before {
  content: '';
  position: absolute;
  left: -0.125rem;
  bottom: 0;
  width: 0.65rem;
  border-top: 1px dashed;
  rotate: -24deg;
  opacity: 0.68;
  transform-origin: left center;
}

.auth-action--signup {
  position: relative;
  padding-left: 0.875rem;
  gap: 0.75rem;
  perspective: 6rem;
}

.auth-action--signup.w-full > span:first-child {
  flex: 1;
  text-align: center;
}

.auth-action__stub {
  display: grid;
  width: 1.875rem;
  height: 100%;
  place-items: center;
  border-left: 1px dashed color-mix(in srgb, currentColor 44%, transparent);
  border-radius: 0 11px 11px 0;
  background: color-mix(in srgb, currentColor 7%, transparent);
  transform-origin: left;
}

.auth-action__stub :deep(svg) {
  width: 0.9375rem;
  height: 0.9375rem;
  stroke-width: 1.8;
  fill: color-mix(in srgb, currentColor 14%, transparent);
}

.auth-action--signup:is(:hover, :focus-visible, :active) .auth-action__stub :deep(svg) {
  fill: #ffd263;
}

@media (prefers-reduced-motion: no-preference) {
  .auth-action--login:is(:hover, :focus-visible, :active) .auth-action__flight svg,
  .auth-action:is(:hover, :focus-visible, :active) .auth-action__arrival-icon {
    animation: auth-arrive 560ms ease-in-out;
  }

  .auth-action--login:is(:hover, :focus-visible, :active) .auth-action__flight::before {
    animation: auth-trail 390ms ease-in-out;
  }

  .auth-action__stub {
    transition: transform 200ms var(--ylf-ease-spring);
  }

  .auth-action--signup:is(:hover, :focus-visible) .auth-action__stub {
    transform: rotateY(-18deg);
  }

  .auth-action--signup::after {
    content: '';
    position: absolute;
    right: 0.3125rem;
    top: 0.125rem;
    width: 0.875rem;
    aspect-ratio: 1;
    clip-path: polygon(50% 0, 62% 36%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 36%);
    background: #ffcb45;
    opacity: 0;
    pointer-events: none;
  }

  .auth-action--signup:active::after {
    animation: auth-spark 270ms var(--ylf-ease-spring) both;
  }

  .auth-action--signup:active .auth-action__stub {
    transform: rotateY(-47deg);
    transition-duration: 75ms;
  }

  .auth-action--signup:is(:hover, :focus-visible, :active) .auth-action__stub :deep(svg),
  .auth-action:is(:hover, :focus-visible, :active) .auth-action__stamp-icon {
    animation: auth-stamp 420ms var(--ylf-ease-spring);
  }
}

@keyframes auth-arrive {
  from {
    transform: translate(-11px, 5px) rotate(18deg) scale(0.75);
  }
  35% {
    transform: translate(-6px, 3px) rotate(-10deg) scale(0.9);
  }
  72% {
    transform: translate(2px, -3px) rotate(-6deg);
  }
}

@keyframes auth-trail {
  from {
    transform: scaleX(0);
  }
}

@keyframes auth-spark {
  from {
    opacity: 0.5;
    transform: translate(-8px, 6px) scale(0.5);
  }
  to {
    opacity: 1;
    transform: translate(6px, -8px) rotate(18deg);
  }
}

@keyframes auth-stamp {
  from {
    transform: scale(0.6) rotate(-30deg);
  }
  62% {
    transform: translateY(-2px) scale(1.2) rotate(10deg);
  }
}
</style>
