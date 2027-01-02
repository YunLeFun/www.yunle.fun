<script setup lang="ts">
import { defineAsyncComponent, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'

const props = withDefaults(defineProps<{
  transparentTop?: boolean
}>(), {
  transparentTop: false,
})

const ready = shallowRef(false)
const scrolled = shallowRef(false)
let stopScrollListener: (() => void) | undefined
let stopDesktopListener: (() => void) | undefined

function updateScrolled() {
  if (!ready.value)
    ready.value = true
  scrolled.value = props.transparentTop && window.scrollY > 24
}

function syncScrollTracking(enabled: boolean) {
  stopScrollListener?.()
  stopScrollListener = undefined
  if (!enabled || !import.meta.client) {
    scrolled.value = false
    return
  }
  if (window.scrollY > 24)
    updateScrolled()
  window.addEventListener('scroll', updateScrolled, { passive: true })
  stopScrollListener = () => {
    window.removeEventListener('scroll', updateScrolled)
  }
}

watch(() => props.transparentTop, (enabled) => {
  if (import.meta.client)
    syncScrollTracking(enabled)
}, { flush: 'post' })

onMounted(() => {
  syncScrollTracking(props.transparentTop)
})

onBeforeUnmount(() => {
  stopScrollListener?.()
  stopDesktopListener?.()
})

const isSkySurface = computed(() => props.transparentTop && !scrolled.value)

// 抽屉内容（遮罩、焦点陷阱、滚动锁）不进入每个页面的入口 chunk：首次打开时才挂载，之后常驻以保留收起动画
const loadDrawer = () => import('./AppHeaderDrawer.vue')
const AppHeaderDrawer = defineAsyncComponent(loadDrawer)

const route = useRoute()
const mobileOpen = shallowRef(false)
const drawerRequested = shallowRef(false)
watch(() => route.fullPath, () => {
  mobileOpen.value = false
})
watch(mobileOpen, (open) => {
  stopDesktopListener?.()
  stopDesktopListener = undefined
  if (!open)
    return
  drawerRequested.value = true
  // 抽屉只属于窄屏：窗口拉宽到桌面布局时自动收起，避免遮罩残留在 PC 页面上
  if (import.meta.client && typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(min-width: 768px)')
    if (mq.matches) {
      mobileOpen.value = false
      return
    }
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches)
        mobileOpen.value = false
    }
    mq.addEventListener('change', onChange)
    stopDesktopListener = () => mq.removeEventListener('change', onChange)
  }
})
function preloadDrawer() {
  // 按下或键盘聚焦时启动下载，避免窄屏首访就拉取抽屉内容。
  void loadDrawer().catch(() => {})
}
function openDrawer() {
  drawerRequested.value = true
  mobileOpen.value = true
}

const items = computed(() => [
  {
    label: '应用',
    hint: '旗舰产品与云端轻应用',
    icon: 'i-lucide-layout-grid',
    tone: 'var(--ylf-dopa-blue)',
    sky: 'var(--ylf-palette-blue)',
    to: '/apps',
    active: route.path === '/apps' || route.path.startsWith('/apps/'),
  },
  {
    label: '会员',
    hint: '点亮全部晴空',
    icon: 'i-lucide-crown',
    tone: 'var(--ylf-dopa-pink)',
    sky: 'var(--ylf-palette-pink)',
    to: '/pricing',
    active: route.path.startsWith('/pricing'),
  },
  {
    label: '博客',
    hint: '幕后与创作手记',
    icon: 'i-lucide-pen-line',
    tone: 'var(--ylf-dopa-amber)',
    sky: 'var(--ylf-palette-sun)',
    to: '/blog',
    active: route.path.startsWith('/blog'),
  },
  {
    label: '日志',
    hint: '版本更新足迹',
    icon: 'i-lucide-history',
    tone: 'var(--ylf-dopa-green)',
    sky: 'var(--ylf-palette-green)',
    to: '/changelog',
    active: route.path.startsWith('/changelog'),
  },
  {
    label: '帮助',
    hint: '指南与常见问题',
    icon: 'i-lucide-life-buoy',
    tone: 'var(--ylf-dopa-cyan)',
    sky: 'var(--ylf-palette-cyan)',
    to: '/docs',
    active: route.path.startsWith('/docs'),
  },
])
</script>

<template>
  <header
    class="ylf-header sticky top-0 z-40 border-b"
    :data-ready="ready ? '' : undefined"
    :data-surface="isSkySurface ? 'sky' : undefined"
  >
    <span data-testid="menu-title" class="sr-only">主导航</span>
    <span data-testid="menu-description" class="sr-only">浏览云乐坊的主要页面和账号入口</span>

    <AppContainer class="flex h-16 items-center gap-3 md:gap-4">
      <div class="flex shrink-0 items-center gap-3">
        <NuxtLink to="/" class="ylf-header__brand inline-flex min-h-11 shrink-0 items-center" aria-label="云乐坊首页">
          <AppLogo class="h-6 w-auto shrink-0 sm:h-7 [&_svg]:h-full [&_svg]:w-auto" />
        </NuxtLink>
        <!-- 原生 details 已响应第一次点击，按交互唤醒再重放点击会立刻合上菜单。 -->
        <LazyYlfSiteMenu hydrate-on-visible />
      </div>

      <nav class="hidden flex-none md:block" aria-label="主导航">
        <ul class="flex items-center gap-2">
          <li v-for="item in items" :key="item.to">
            <NuxtLink
              :to="item.to"
              :aria-current="item.active ? 'page' : undefined"
              :data-active="item.active ? '' : undefined"
              class="ylf-header__link ylf-header__link--desktop"
            >
              {{ item.label }}
            </NuxtLink>
          </li>
        </ul>
      </nav>

      <div class="ylf-header__actions ml-auto flex items-center gap-1.5">
        <LazyAppMotionToggle hydrate-on-visible />
        <LazyAppColorModeButton hydrate-on-visible />
        <!--
        首页保持可预渲染；认证区域在服务端与客户端均预留相同最小尺寸，
        内容变宽时自然扩展且不参与 flex 压缩，避免控件溢出或互相遮挡。
      -->
        <div
          data-testid="header-auth-slot"
          class="hidden min-w-24 shrink-0 items-center justify-end gap-1.5 md:flex lg:min-w-48"
        >
          <ClientOnly>
            <HeaderAuthArea />

            <template #fallback>
              <HeaderAuthSkeleton />
            </template>
          </ClientOnly>
        </div>

        <button
          type="button"
          data-slot="button"
          data-variant="ghost"
          data-size="icon-lg"
          class="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[12px] border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-colors duration-150 outline-none select-none hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 md:hidden dark:hover:bg-muted/50"
          aria-label="打开主导航"
          :aria-expanded="mobileOpen"
          aria-haspopup="dialog"
          @pointerdown="preloadDrawer"
          @focus="preloadDrawer"
          @click="openDrawer"
        >
          <Icon name="i-lucide-menu" class="size-5" aria-hidden="true" />
        </button>
        <AppHeaderDrawer v-if="drawerRequested" v-model:open="mobileOpen" :items="items" @navigate="mobileOpen = false" />
      </div>
    </AppContainer>
  </header>
</template>

<style scoped>
.ylf-header:not([data-surface='sky']) {
  background-color: var(--ylf-c-bg);
  border-color: var(--ylf-liquid-border);
  box-shadow: var(--ylf-header-rim);
}

@supports (mask-image: linear-gradient(black, transparent)) and
  ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .ylf-header:not([data-surface='sky']) {
    background-color: transparent;
  }

  /* 多取样一段下方内容，再裁回导航栏，避免高分屏上文字在模糊边缘重现。 */
  .ylf-header:not([data-surface='sky'])::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset: 0 0 -100%;
    pointer-events: none;
    mask-image: linear-gradient(black 50%, transparent 50%);
    background-color: var(--ylf-glass-bg);
    background:
      linear-gradient(115deg, color-mix(in srgb, var(--ylf-c-brand) 4%, transparent), transparent 50%),
      color-mix(in srgb, var(--ylf-glass-bg) 85%, transparent);
    /* 标准属性需写在前缀之后，避免压缩时只剩 WebKit 声明。 */
    -webkit-backdrop-filter: var(--ylf-liquid-blur);
    backdrop-filter: var(--ylf-liquid-blur);
  }
}

/* WebKit can skip a masked backdrop while the page scrolls. */
@supports (-webkit-backdrop-filter: blur(1px)) {
  .ylf-header:not([data-surface='sky'])::before {
    background-color: var(--ylf-c-bg);
  }
}

@media (prefers-reduced-transparency: reduce), (forced-colors: active) {
  .ylf-header:not([data-surface='sky']) {
    background-color: var(--ylf-c-bg);
    box-shadow: none;
  }

  .ylf-header:not([data-surface='sky'])::before {
    content: none;
  }
}

.ylf-header[data-ready] {
  transition:
    background-color var(--ylf-duration-normal) var(--ylf-ease-standard),
    border-color var(--ylf-duration-normal) var(--ylf-ease-standard);
}

.ylf-header__link {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 2.75rem;
  padding: var(--ylf-space-2) var(--ylf-space-4);
  border-radius: var(--ylf-radius-sm);
  background: transparent;
  color: var(--ylf-c-text-2);
  font-family: var(--ylf-font-body);
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1.25rem;
  white-space: nowrap;
  transition:
    background-color var(--ylf-duration-fast) var(--ylf-ease-standard),
    color var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.ylf-header__link--desktop {
  justify-content: center;
  min-width: 3.75rem;
}

.ylf-header__link:hover {
  background: var(--ylf-c-bg-soft);
  color: var(--ylf-c-text);
}

.ylf-header__link[data-active] {
  color: var(--ylf-c-brand-hover);
}

.ylf-header__link--desktop[data-active]::after {
  position: absolute;
  bottom: 3px;
  left: calc(50% - 8px);
  width: 16px;
  height: 2px;
  border-radius: var(--ylf-radius-pill);
  background: currentColor;
  content: '';
}

/* Keep keyboard focus inside the hit area so adjacent states never touch. */
.ylf-header__link:focus-visible {
  outline: 2px solid var(--ylf-c-brand);
  outline-offset: -2px;
  box-shadow: none;
}

.ylf-header__actions :deep([data-slot='button']) {
  min-width: 2.75rem;
  min-height: 2.75rem;
  font-size: 0.9375rem;
}

.ylf-header__actions :deep([data-icon]) {
  width: 1.25rem;
  height: 1.25rem;
}
</style>
