<script setup lang="ts">
import type { User } from '~/composables/auth/types'
import type { CloudAchievement } from '~/types/cloud-achievements'
import { Button } from '@/components/ui/button'
import { accountLabel } from '~/utils/displayName'
import { maskPhone } from '~/utils/mask'

type AccountPanelUser = Pick<User, 'id' | 'login' | 'email' | 'phone' | 'nickname' | 'avatar'>

const props = withDefaults(defineProps<{
  user: AccountPanelUser
  isMember?: boolean
  /** The active account's persisted cosmetic, supplied by the menu. */
  equippedCloud?: CloudAchievement | null
  variant?: 'popover' | 'drawer'
}>(), {
  isMember: false,
  variant: 'popover',
})

const emit = defineEmits<{
  close: []
  logout: []
}>()

// 触屏浏览器可能到松手时才匹配 :active。手指按下就反馈，滚动取消时立即复位。
const touchingIdentity = ref(false)

const secondaryLinks = [
  { to: '/profile/apps', icon: 'i-lucide-layout-grid', label: '我的应用', testId: 'account-apps-link' },
  { to: '/settings', icon: 'i-lucide-settings', label: '账户设置', testId: 'account-settings-link' },
]
const displayName = computed(() => accountLabel(props.user))
const secondaryIdentity = computed(() =>
  props.user.email
  || (props.user.phone ? maskPhone(props.user.phone) : '')
  || (props.user.login ? `@${props.user.login}` : ''),
)
</script>

<template>
  <section
    class="ylf-account-panel max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain"
    :class="`ylf-account-panel--${variant}`"
    aria-label="账户快捷菜单"
    data-testid="user-account-panel"
  >
    <div class="space-y-2.5 p-2.5">
      <NuxtLink
        to="/profile"
        class="ylf-account-panel__identity group flex min-h-17 items-center gap-3 rounded-[16px] p-3 outline-none hover:bg-primary/[0.07] focus-visible:ring-2 focus-visible:ring-ring motion-safe:transition-colors"
        data-testid="account-profile-link"
        :data-member-pressed="(isMember && touchingIdentity) || undefined"
        @pointerdown="touchingIdentity = $event.pointerType === 'touch'"
        @pointerup="touchingIdentity = false"
        @pointercancel="touchingIdentity = false"
        @click="emit('close')"
      >
        <MemberAvatar
          :user-id="user.id"
          :src="user.avatar"
          :alt="displayName"
          size="xl"
          :is-member="isMember"
          :equipped-cloud="equippedCloud"
          ring-class="ring-(color:--ylf-surface)"
          class="shrink-0"
        />

        <span class="min-w-0 flex-1">
          <span class="flex items-center gap-2">
            <span class="truncate text-base font-semibold text-foreground">
              {{ displayName }}
            </span>
            <MemberBadge v-if="isMember" variant="nickname" />
            <span v-else class="shrink-0 text-xs font-medium text-muted-foreground">
              普通用户
            </span>
          </span>
          <span v-if="secondaryIdentity" class="mt-0.5 block truncate text-xs text-muted-foreground">
            {{ secondaryIdentity }}
          </span>
        </span>

        <Icon
          name="i-lucide-chevron-right"
          class="ylf-account-panel__chevron size-4 shrink-0 text-muted-foreground/70"
          aria-hidden="true"
        />
      </NuxtLink>

      <WalletQuickBalances @navigate="emit('close')" />
      <div class="grid grid-cols-2 gap-2">
        <NuxtLink
          v-for="item in secondaryLinks" :key="item.to" :to="item.to"
          class="group flex min-h-11 items-center gap-2 rounded-[12px] px-2 text-sm font-medium outline-none hover:bg-primary/[0.07] hover:text-primary focus-visible:ring-2 focus-visible:ring-ring motion-safe:transition-colors"
          :data-testid="item.testId"
          @click="emit('close')"
        >
          <Icon :name="item.icon" class="size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
          {{ item.label }}
        </NuxtLink>
      </div>
    </div>

    <div class="ylf-account-panel__footer border-t border-border/60 bg-muted/20 p-2">
      <Button
        type="button"
        variant="ghost"
        class="ylf-account-panel__logout flex min-h-10 w-full justify-start gap-2.5 rounded-[10px] px-3 text-xs font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive dark:hover:bg-destructive/15"
        data-testid="account-logout"
        @click="emit('logout')"
      >
        <Icon name="i-lucide-log-out" class="size-4" aria-hidden="true" />
        <span class="flex-1 text-left">退出登录</span>
      </Button>
    </div>
  </section>
</template>

<style scoped>
.ylf-account-panel {
  color: var(--ui-text);
}

/* The enclosing Popover/Sheet owns the material, border, radius and clipping. */
.ylf-account-panel--popover {
  width: 21rem;
  max-width: 100%;
}

.ylf-account-panel--drawer {
  width: 100%;
  padding-bottom: env(safe-area-inset-bottom);
}

.ylf-account-panel__footer {
  box-shadow: inset 0 1px 0 0 var(--ylf-liquid-specular-side);
}

.ylf-account-panel__chevron {
  transition:
    translate 180ms cubic-bezier(0.22, 1, 0.36, 1),
    color 150ms ease;
}

@media (hover: hover) {
  .group:hover .ylf-account-panel__chevron {
    translate: 2px 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ylf-account-panel__chevron {
    transition-duration: 0.01ms !important;
  }

  .group:hover .ylf-account-panel__chevron {
    translate: none;
    transform: none;
  }
}
</style>
