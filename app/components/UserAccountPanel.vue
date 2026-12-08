<script setup lang="ts">
import type { User } from '~/composables/auth/types'
import type { CloudAchievement } from '~/types/cloud-achievements'
import { Button } from '@/components/ui/button'
import { liquidTile } from '@/components/ui/surface'
import { maskPhone } from '~/utils/mask'

type AccountPanelUser = Pick<User, 'id' | 'login' | 'email' | 'phone' | 'nickname' | 'avatar'>

const props = withDefaults(defineProps<{
  user: AccountPanelUser
  isMember?: boolean
  /** The active account's persisted cosmetic, supplied by the menu. */
  equippedCloud?: CloudAchievement | null
  coinBalance?: number
  coinLoading?: boolean
  variant?: 'popover' | 'drawer'
}>(), {
  isMember: false,
  coinBalance: 0,
  coinLoading: false,
  variant: 'popover',
})

const emit = defineEmits<{
  close: []
  logout: []
}>()

const displayName = computed(() => props.user.nickname || props.user.login || '用户')
const secondaryIdentity = computed(() =>
  props.user.email
  || (props.user.phone ? maskPhone(props.user.phone) : '')
  || (props.user.login ? `@${props.user.login}` : ''),
)
</script>

<template>
  <section
    class="ylf-account-panel"
    :class="`ylf-account-panel--${variant}`"
    aria-label="账户快捷菜单"
    data-testid="user-account-panel"
  >
    <div class="space-y-2.5 p-2.5">
      <NuxtLink
        to="/profile"
        class="ylf-account-panel__identity group flex min-h-17 items-center gap-3 rounded-[16px] p-3 transition-colors outline-none hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/[0.05]"
        :class="liquidTile"
        data-testid="account-profile-link"
        @click="emit('close')"
      >
        <MemberAvatar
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
            <MemberBadge v-if="isMember" size="xs" />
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

      <div class="grid grid-cols-2 gap-2" aria-label="账户快捷入口">
        <NuxtLink
          to="/wallet"
          class="ylf-account-panel__shortcut group flex min-h-14 min-w-0 items-center gap-2.5 rounded-[14px] p-2.5 transition-[transform,border-color,background-color] duration-150 outline-none hover:border-border hover:bg-muted/45 focus-visible:ring-2 focus-visible:ring-ring"
          :class="liquidTile"
          data-testid="account-wallet-link"
          :aria-label="coinLoading ? '我的云币，加载中' : `我的云币，${coinBalance} 云币`"
          @click="emit('close')"
        >
          <span class="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-foreground/[0.05] text-foreground/75 transition-colors group-hover:text-foreground dark:bg-white/[0.06]">
            <Icon name="i-lucide-coins" class="size-4" aria-hidden="true" />
          </span>
          <span class="flex min-w-0 flex-1 items-center gap-1 text-sm leading-none font-semibold text-foreground">
            <AppSkeleton
              v-if="coinLoading"
              class="h-4 w-10 rounded"
              data-testid="account-coin-skeleton"
            />
            <template v-else>
              <span class="tabular-nums" data-testid="account-coin-balance">{{ coinBalance }}</span>
              <span>云币</span>
            </template>
          </span>
        </NuxtLink>

        <NuxtLink
          to="/apps"
          class="ylf-account-panel__shortcut group flex min-h-14 min-w-0 items-center gap-2.5 rounded-[14px] p-2.5 transition-[transform,border-color,background-color] duration-150 outline-none hover:border-border hover:bg-muted/45 focus-visible:ring-2 focus-visible:ring-ring"
          :class="liquidTile"
          data-testid="account-apps-link"
          @click="emit('close')"
        >
          <span class="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-foreground/[0.05] text-foreground/75 transition-colors group-hover:text-foreground dark:bg-white/[0.06]">
            <Icon name="i-lucide-layout-grid" class="size-4" aria-hidden="true" />
          </span>
          <span class="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
            我的应用
          </span>
        </NuxtLink>
      </div>

      <NuxtLink
        to="/settings"
        class="group flex min-h-11 items-center gap-3 rounded-[12px] px-2 py-1.5 text-sm font-medium text-foreground transition-colors outline-none hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/[0.05]"
        data-testid="account-settings-link"
        @click="emit('close')"
      >
        <span class="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-foreground/[0.04] text-foreground/70 transition-colors group-hover:text-foreground dark:bg-white/[0.05] dark:text-foreground/75">
          <Icon name="i-lucide-settings" class="size-4" aria-hidden="true" />
        </span>
        <span class="flex-1">账户设置</span>
        <Icon
          name="i-lucide-chevron-right"
          class="ylf-account-panel__chevron size-4 shrink-0 text-muted-foreground/70"
          aria-hidden="true"
        />
      </NuxtLink>
    </div>

    <div class="ylf-account-panel__footer border-t border-border/60 bg-muted/20 p-2">
      <Button
        type="button"
        variant="ghost"
        class="ylf-account-panel__logout flex min-h-10 w-full justify-start gap-2.5 rounded-[10px] px-3 text-xs font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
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

  .ylf-account-panel__shortcut:hover,
  .ylf-account-panel__shortcut:focus-visible {
    transform: translateY(-1px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ylf-account-panel__chevron,
  .ylf-account-panel__shortcut {
    transition-duration: 0.01ms !important;
  }

  .group:hover .ylf-account-panel__chevron,
  .ylf-account-panel__shortcut:hover,
  .ylf-account-panel__shortcut:focus-visible {
    translate: none;
    transform: none;
  }
}
</style>
