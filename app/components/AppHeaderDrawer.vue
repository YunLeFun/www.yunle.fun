<script setup lang="ts">
import type { User } from '~/composables/auth/types'
import { ChevronRightIcon } from '@lucide/vue'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { liquidPill, liquidTile } from '@/components/ui/surface'
import { accountLabel } from '~/utils/displayName'

interface DrawerNavItem {
  label: string
  hint: string
  icon: string
  tone?: string
  sky?: string
  to: string
  active: boolean
}

const props = defineProps<{
  items: DrawerNavItem[]
}>()

const emit = defineEmits<{
  navigate: []
}>()

const open = defineModel<boolean>('open', { default: false })

const route = useRoute()
// 只读登录态展示账号卡片；登录恢复由全局中间件负责
const user = useState<User | null>('auth_user', () => null)
const accountName = computed(() => accountLabel(user.value))
const { equipped: equippedCloud } = useCloudAchievementDisplay()
const loggingOut = shallowRef(false)

const appsActive = computed(() =>
  route.path === '/apps' || route.path.startsWith('/apps/'),
)

const downloadActive = computed(() => route.path.startsWith('/download'))

const navItems = computed<DrawerNavItem[]>(() => [
  ...props.items.filter(item => item.to !== '/apps'),
  {
    label: '客户端下载',
    hint: '桌面与移动端入口',
    icon: 'i-lucide-download',
    to: '/download',
    active: downloadActive.value,
  },
])

const accountQuickLinks = [
  { label: '我的应用', to: '/profile/apps', icon: 'i-lucide-layout-grid' },
  { label: '设置', to: '/settings', icon: 'i-lucide-settings' },
] as const

async function handleLogout() {
  if (loggingOut.value)
    return
  loggingOut.value = true
  try {
    const { useTcbAuthSession } = await import('~/composables/auth/useAuthSession')
    await useTcbAuthSession().logout()
    emit('navigate')
  }
  finally {
    loggingOut.value = false
  }
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent
      class="ylf-nav-drawer flex w-[min(20.5rem,86vw)] flex-col gap-0 overflow-x-hidden border-l border-border/70 p-0"
      side="right"
    >
      <SheetHeader class="ylf-nav-drawer__header flex h-16 shrink-0 flex-row items-center justify-between border-b border-border/60 px-5 py-0">
        <NuxtLink
          to="/"
          class="inline-flex min-h-11 items-center rounded-[10px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          aria-label="云乐坊首页"
          @click="emit('navigate')"
        >
          <AppLogo class="h-6 w-auto [&_svg]:h-full [&_svg]:w-auto" />
        </NuxtLink>
        <SheetTitle class="sr-only">
          主导航
        </SheetTitle>
        <SheetDescription class="sr-only">
          浏览云乐坊的主要页面和账号入口
        </SheetDescription>
      </SheetHeader>

      <div class="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
        <section
          v-if="user"
          class="ylf-nav-drawer__item rounded-[16px] p-2"
          :class="liquidTile"
          style="--i: 0"
          aria-label="当前账号"
        >
          <NuxtLink
            to="/profile"
            class="group flex items-center gap-3 rounded-[12px] px-2 py-1.5 transition-colors hover:bg-foreground/[0.04]"
            @click="emit('navigate')"
          >
            <MemberAvatar
              :user-id="user.id"
              :src="user.avatar"
              :alt="accountName"
              size="md"
              :equipped-cloud="equippedCloud"
            />
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-semibold text-foreground">
                {{ accountName }}
              </span>
              <span class="block truncate text-xs text-muted-foreground">
                {{ user.login ? `@${user.login}` : '个人中心' }}
              </span>
            </span>
            <ChevronRightIcon class="ylf-nav-drawer__chevron size-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />
          </NuxtLink>

          <WalletQuickBalances v-if="open" class="mt-2" @navigate="emit('navigate')" />
          <div class="mt-1 grid grid-cols-2 gap-1">
            <NuxtLink
              v-for="quick in accountQuickLinks"
              :key="quick.to"
              :to="quick.to"
              class="flex min-h-12 min-w-0 items-center gap-1.5 rounded-[10px] px-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground"
              @click="emit('navigate')"
            >
              <Icon :name="quick.icon" class="mx-2 size-4 shrink-0" aria-hidden="true" />
              <span class="truncate">{{ quick.label }}</span>
            </NuxtLink>
          </div>
        </section>

        <NuxtLink
          to="/apps"
          class="ylf-nav-drawer__item ylf-nav-drawer__featured ylf-liquid-tile group flex items-center gap-3 rounded-[16px] border px-2 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          :class="appsActive
            ? 'border-foreground/15 bg-foreground/[0.04] dark:border-white/15 dark:bg-white/[0.04]'
            : 'border-border/70 bg-muted/30 hover:border-border hover:bg-muted/55'"
          :aria-current="appsActive ? 'page' : undefined"
          :data-active="appsActive ? '' : undefined"
          style="--i: 1"
          @click="emit('navigate')"
        >
          <span
            class="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--ylf-ink-bg)] text-[var(--ylf-ink-fg)] transition-colors"
          >
            <Icon name="i-lucide-compass" class="size-4" aria-hidden="true" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-semibold text-foreground">浏览应用</span>
            <span class="block truncate text-xs text-muted-foreground">旗舰产品与即开云应用</span>
          </span>
          <span
            v-if="appsActive"
            :class="liquidPill"
          >
            <span class="size-1.5 rounded-full bg-primary" aria-hidden="true" />
            当前
          </span>
          <ChevronRightIcon
            v-else
            class="ylf-nav-drawer__chevron size-4 shrink-0 text-muted-foreground/70"
            aria-hidden="true"
          />
        </NuxtLink>

        <nav aria-label="移动端主导航">
          <p class="mb-1 px-2 text-xs font-medium text-muted-foreground/70">
            导航
          </p>
          <ul class="space-y-0.5">
            <li
              v-for="(item, index) in navItems"
              :key="item.to"
              class="ylf-nav-drawer__item"
              :style="{ '--i': index + 2 }"
            >
              <NuxtLink
                :to="item.to"
                class="group flex min-h-12 items-center gap-3 rounded-[12px] px-2 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                :class="item.active
                  ? 'bg-foreground/[0.05] text-foreground dark:bg-white/[0.06]'
                  : 'text-foreground hover:bg-foreground/[0.035] dark:hover:bg-white/[0.04]'"
                :data-active="item.active ? '' : undefined"
                :aria-current="item.active ? 'page' : undefined"
                data-vt="page-header"
                data-vt-link="page-header"
                @click="emit('navigate')"
              >
                <span
                  class="flex size-8 shrink-0 items-center justify-center rounded-[9px] transition-colors"
                  :class="item.active
                    ? 'bg-background text-foreground shadow-xs dark:bg-white/[0.1]'
                    : 'bg-foreground/[0.04] text-foreground/70 group-hover:text-foreground dark:bg-white/[0.05] dark:text-foreground/75'"
                >
                  <Icon :name="item.icon" class="size-4" aria-hidden="true" />
                </span>
                <span class="min-w-0 flex-1">
                  <span class="block text-[15px] font-medium leading-tight text-foreground">{{ item.label }}</span>
                  <span class="mt-0.5 block truncate text-xs text-muted-foreground">{{ item.hint }}</span>
                </span>
                <span
                  v-if="item.active"
                  :class="liquidPill"
                >
                  <span class="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                  当前
                </span>
              </NuxtLink>
            </li>
          </ul>
        </nav>
      </div>

      <div
        class="ylf-nav-drawer__footer mt-auto border-t border-border/60 bg-muted/20 px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
      >
        <div v-if="user" class="flex items-center justify-between gap-3">
          <ClientOnly>
            <LazyNotificationBell />

            <template #fallback>
              <div class="size-10" aria-hidden="true" />
            </template>
          </ClientOnly>

          <button
            type="button"
            class="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[10px] px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground disabled:opacity-50"
            :disabled="loggingOut"
            @click="handleLogout"
          >
            <Icon name="i-lucide-log-out" class="size-3.5" aria-hidden="true" />
            <span>{{ loggingOut ? '正在退出…' : '退出登录' }}</span>
          </button>
        </div>

        <div v-else class="flex flex-col gap-3">
          <p class="text-xs leading-relaxed text-muted-foreground">
            登录云乐坊账号，跨应用同步云币与进度
          </p>
          <ClientOnly>
            <HeaderAuthArea guest-presentation="labeled" guest-layout="grid" />

            <template #fallback>
              <HeaderAuthSkeleton />
            </template>
          </ClientOnly>
        </div>
      </div>
    </SheetContent>
  </Sheet>
</template>

<!-- 抽屉通过 Portal 渲染到 body，其外框样式不受 scoped 约束，这里用不带作用域的类名维护。 -->
<style>
.ylf-nav-drawer {
  box-shadow: var(--ylf-liquid-drawer-shadow);
}

.ylf-nav-drawer a[data-active]:not(.ylf-nav-drawer__featured) {
  box-shadow: var(--ylf-liquid-pill-rim);
}

.ylf-nav-drawer__footer {
  box-shadow: inset 0 1px 0 0 var(--ylf-liquid-specular-side);
}

.ylf-nav-drawer[data-state='open'] {
  animation: ylf-nav-drawer-in 280ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ylf-nav-drawer[data-state='closed'] {
  animation: ylf-nav-drawer-out 180ms cubic-bezier(0.4, 0, 1, 1) forwards;
}

@keyframes ylf-nav-drawer-in {
  from {
    translate: 100% 0;
  }
}

@keyframes ylf-nav-drawer-out {
  to {
    translate: 100% 0;
  }
}

.ylf-nav-drawer [data-slot='sheet-close'] {
  top: 0.625rem;
  right: 0.75rem;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 12px;
  color: var(--ylf-c-text-2);
}

@media (hover: hover) {
  .ylf-nav-drawer [data-slot='sheet-close']:hover {
    background: color-mix(in srgb, var(--ylf-c-text) 7%, transparent);
    color: var(--ylf-c-text);
  }
}

.ylf-nav-drawer [data-slot='sheet-close']:active {
  background: color-mix(in srgb, var(--ylf-c-text) 10%, transparent);
  color: var(--ylf-c-text);
}

.ylf-nav-drawer__item {
  animation: ylf-nav-item-in 180ms ease-out calc(40ms + var(--i, 0) * 18ms) backwards;
}

@keyframes ylf-nav-item-in {
  from {
    opacity: 0;
    translate: 0 4px;
  }
}

.ylf-nav-drawer__chevron {
  transition:
    translate 180ms cubic-bezier(0.22, 1, 0.36, 1),
    color 150ms ease;
}

@media (hover: hover) {
  .group:hover .ylf-nav-drawer__chevron {
    translate: 2px 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ylf-nav-drawer[data-state='open'],
  .ylf-nav-drawer__item {
    animation: none;
  }

  .ylf-nav-drawer[data-state='closed'] {
    animation: ylf-nav-drawer-fade 120ms linear forwards;
  }

  .group:hover .ylf-nav-drawer__chevron {
    translate: none;
  }
}

@keyframes ylf-nav-drawer-fade {
  to {
    opacity: 0;
  }
}
</style>
