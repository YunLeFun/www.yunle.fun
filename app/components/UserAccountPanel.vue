<script setup lang="ts">
import type { User } from '~/composables/auth/types'
import type { CloudAchievement } from '~/types/cloud-achievements'
import { Button } from '@/components/ui/button'
import { liquidTile } from '@/components/ui/surface'
import { walletAssets } from '~/config/wallet-assets'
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
  coinLoading: false,
  variant: 'popover',
})

const emit = defineEmits<{
  close: []
  logout: []
}>()

const coinLabel = computed(() => props.coinLoading ? '我的云币，加载中' : props.coinBalance == null ? '查看云币' : `我的云币，${props.coinBalance} 云币`)
const secondaryLinks = [
  { to: '/apps', icon: 'i-lucide-layout-grid', label: '我的应用', testId: 'account-apps-link' },
  { to: '/settings', icon: 'i-lucide-settings', label: '账户设置', testId: 'account-settings-link' },
]
const displayName = computed(() => props.user.nickname || props.user.login || '用户')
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
          v-for="item in walletAssets" :key="item.to" :to="item.to"
          class="ylf-account-panel__shortcut flex min-w-0 flex-col gap-1 rounded-[14px] p-2.5 text-sm font-semibold outline-none hover:border-border focus-visible:ring-2 focus-visible:ring-ring motion-safe:transition-transform"
          :class="liquidTile"
          :data-testid="item.asset === 'coin' ? 'account-wallet-link' : 'account-points-link'"
          :aria-label="item.asset === 'coin' ? coinLabel : undefined"
          @click="emit('close')"
        >
          <span class="flex items-center gap-2">
            <WalletAssetIcon :asset="item.asset" compact />
            {{ item.label }}
          </span>
          <AppSkeleton v-if="item.asset === 'coin' && coinLoading" class="h-4 w-12 rounded" data-testid="account-coin-skeleton" />
          <span v-else-if="item.asset === 'coin' && coinBalance != null" class="tabular-nums [overflow-wrap:anywhere]" data-testid="account-coin-balance">{{ coinBalance.toLocaleString('zh-CN') }}</span>
          <span v-else class="text-xs leading-5 font-normal text-muted">{{ item.hint }}</span>
        </NuxtLink>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <NuxtLink
          v-for="item in secondaryLinks" :key="item.to" :to="item.to"
          class="group flex min-h-11 items-center gap-2 rounded-[12px] px-2 text-sm font-medium outline-none hover:bg-muted/45 focus-visible:ring-2 focus-visible:ring-ring"
          :data-testid="item.testId"
          @click="emit('close')"
        >
          <Icon :name="item.icon" class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          {{ item.label }}
        </NuxtLink>
      </div>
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
