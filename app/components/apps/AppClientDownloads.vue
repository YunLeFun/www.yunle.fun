<script setup lang="ts">
import type { AppDetailMeta } from '~/utils/app-detail'
import { useSaierWindowsRelease } from '~/composables/useSaierWindowsRelease'
import { saierWindowsFallback } from '~/utils/saier-release'

const props = defineProps<{
  meta: AppDetailMeta
  appName: string
}>()

type PlatformId = 'web' | 'ios' | 'android' | 'macos' | 'windows' | 'linux'

interface PlatformAction {
  href: string
  label: string
  icon: string
  trailing?: boolean
  color?: 'primary' | 'neutral'
  variant?: 'solid' | 'outline'
}

interface PlatformDownloadCard {
  id: PlatformId
  title: string
  tag?: string
  icon: string
  topMeta?: string | null
  showLiveDot?: boolean
  description: string
  actions: PlatformAction[]
  status?: {
    text: string
    amber?: boolean
  }
}

const clients = computed(() => props.meta.clients)
const saierWindows = useSaierWindowsRelease(() =>
  props.meta.landing?.slug === 'saier' && clients.value.windowsInstallerUrl === saierWindowsFallback.installer,
)

const platformCards = computed<PlatformDownloadCard[]>(() => {
  const cards: PlatformDownloadCard[] = []
  const c = clients.value

  if (c.hasWebClient && props.meta.primaryUrl) {
    cards.push({
      id: 'web',
      title: 'Web 网页版',
      tag: c.webBadgeLabel || 'PWA',
      icon: 'i-lucide-globe',
      showLiveDot: true,
      description: c.webDescription || '无需安装打开即用，支持桌面 PWA 窗口化与离线存储',
      actions: [
        {
          href: props.meta.primaryUrl,
          label: c.webActionLabel || '打开网页版',
          icon: 'i-lucide-arrow-up-right',
          trailing: true,
        },
      ],
    })
  }

  if (c.hasIosClient) {
    const actions: PlatformAction[] = []
    if (c.iosAppStoreUrl) {
      actions.push({
        href: c.iosAppStoreUrl,
        label: 'App Store',
        icon: 'i-lucide-download',
      })
    }
    if (c.iosTestFlightUrl) {
      actions.push({
        href: c.iosTestFlightUrl,
        label: 'TestFlight 内测',
        icon: 'i-lucide-flask-conical',
        color: c.iosAppStoreUrl ? 'neutral' : 'primary',
        variant: c.iosAppStoreUrl ? 'outline' : 'solid',
      })
    }
    cards.push({
      id: 'ios',
      title: 'iOS / iPadOS',
      icon: 'i-ri-apple-fill',
      topMeta: c.iosMinimumVersion,
      description: c.iosDescription || `${props.appName} 原生 SwiftUI，支持桌面/锁屏小组件与快捷指令`,
      actions,
      status: actions.length === 0
        ? {
            text: c.iosStatusLabel || '即将上线',
            amber: Boolean(c.iosStatusLabel),
          }
        : undefined,
    })
  }

  if (c.hasAndroidClient) {
    const actions: PlatformAction[] = c.androidApkUrl
      ? [{ href: c.androidApkUrl, label: '下载最新 APK', icon: 'i-lucide-download' }]
      : !c.androidStatusLabel && c.githubReleasesUrl
          ? [{ href: c.githubReleasesUrl, label: '前往 Releases 获取', icon: 'i-lucide-package', color: 'neutral', variant: 'outline' }]
          : []
    cards.push({
      id: 'android',
      title: 'Android',
      icon: 'i-ri-android-fill',
      topMeta: c.androidMinimumVersion,
      description: c.androidDescription || '原生 Jetpack Compose，支持 3 款 Glance 小组件与本地提醒',
      actions,
      status: actions.length === 0
        ? {
            text: c.androidStatusLabel || '即将上线',
            amber: Boolean(c.androidStatusLabel),
          }
        : undefined,
    })
  }

  const desktopSpecs: Array<{
    enabled: boolean
    id: 'macos' | 'windows' | 'linux'
    title: string
    icon: string
    url: string | null
    defaultActionLabel: string
    minVersion: string | null
    statusLabel: string | null
    description: string | null
    defaultDescription: string
  }> = [
    {
      enabled: c.hasMacosClient,
      id: 'macos',
      title: 'macOS',
      icon: 'i-ri-apple-fill',
      url: c.macosDmgUrl,
      defaultActionLabel: c.macosActionLabel || '下载 macOS DMG',
      minVersion: c.macosMinimumVersion,
      statusLabel: c.macosStatusLabel,
      description: c.macosDescription,
      defaultDescription: '原生桌面客户端，支持系统级压感与本地高性能渲染',
    },
    {
      enabled: c.hasWindowsClient,
      id: 'windows',
      title: 'Windows',
      icon: 'i-ri-windows-fill',
      url: saierWindows.value?.installer ?? c.windowsInstallerUrl,
      defaultActionLabel: c.windowsActionLabel || '下载 Windows 安装包',
      minVersion: c.windowsMinimumVersion,
      statusLabel: c.windowsStatusLabel,
      description: c.windowsDescription,
      defaultDescription: '原生桌面客户端，支持高帧率绘制与本地工程存盘',
    },
    {
      enabled: c.hasLinuxClient,
      id: 'linux',
      title: 'Linux',
      icon: 'i-lucide-terminal',
      url: c.linuxPackageUrl,
      defaultActionLabel: c.linuxActionLabel || '下载 Linux 安装包',
      minVersion: c.linuxMinimumVersion,
      statusLabel: c.linuxStatusLabel,
      description: c.linuxDescription,
      defaultDescription: '原生桌面客户端，支持开源桌面发行版打包',
    },
  ]

  for (const spec of desktopSpecs) {
    if (!spec.enabled)
      continue
    const actions: PlatformAction[] = spec.url
      ? [{ href: spec.url, label: spec.defaultActionLabel, icon: 'i-lucide-download' }]
      : !spec.statusLabel && c.githubReleasesUrl
          ? [{ href: c.githubReleasesUrl, label: '前往 Releases 获取', icon: 'i-lucide-package', color: 'neutral', variant: 'outline' }]
          : []
    if (spec.id === 'windows' && c.windowsArm64Url) {
      actions.push({
        href: c.windowsArm64Url,
        label: '下载 ARM64 ZIP',
        icon: 'i-lucide-download',
        color: 'neutral',
        variant: 'outline',
      })
    }
    if (spec.id === 'windows' && saierWindows.value) {
      actions.push({
        href: saierWindows.value.portable,
        label: '下载便携版 (.zip)',
        icon: 'i-lucide-package',
        color: 'neutral',
        variant: 'outline',
      })
    }
    cards.push({
      id: spec.id,
      title: spec.title,
      tag: '桌面端',
      icon: spec.icon,
      topMeta: spec.minVersion,
      description: spec.description || spec.defaultDescription,
      actions,
      status: actions.length === 0
        ? {
            text: spec.statusLabel || '即将上线',
            amber: Boolean(spec.statusLabel),
          }
        : undefined,
    })
  }

  return cards
})

const gridColumnsClass = computed(() => {
  if (platformCards.value.length <= 1)
    return 'max-w-md sm:grid-cols-1'
  if (platformCards.value.length === 2)
    return 'sm:grid-cols-2'
  if (platformCards.value.length === 4)
    return 'sm:grid-cols-2'
  return 'sm:grid-cols-3'
})

const detectedPlatform = shallowRef<PlatformId | null>(null)

function detectVisitorOs(): PlatformId {
  if (typeof navigator === 'undefined')
    return 'web'
  const ua = navigator.userAgent || ''
  const maxTouchPoints = typeof navigator.maxTouchPoints === 'number' ? navigator.maxTouchPoints : 0
  if (/iphone|ipad|ipod/i.test(ua) || (maxTouchPoints > 1 && /macintosh/i.test(ua)))
    return 'ios'
  if (/android/i.test(ua))
    return 'android'
  if (/macintosh|mac os x/i.test(ua))
    return 'macos'
  if (/windows/i.test(ua))
    return 'windows'
  if (/linux/i.test(ua))
    return 'linux'
  return 'web'
}

onMounted(() => {
  const available = new Set(platformCards.value.map(card => card.id))
  const visitorOs = detectVisitorOs()

  if (available.has(visitorOs))
    detectedPlatform.value = visitorOs
  else if (available.has('web'))
    detectedPlatform.value = 'web'
  else
    detectedPlatform.value = null
})
</script>

<template>
  <section id="downloads" aria-labelledby="downloads-title" class="scroll-mt-24 space-y-4">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="downloads-title" class="app-detail-label mb-0!">
        客户端下载
      </h2>
      <span class="text-xs text-dimmed">
        {{ meta.landing?.clientsSubtitle || '跨端数据与云乐坊账号实时同步' }}
      </span>
    </div>

    <div class="grid grid-cols-1 gap-3" :class="gridColumnsClass">
      <article
        v-for="card in platformCards"
        :key="card.id"
        :data-platform="card.id"
        class="download-card min-w-0 flex flex-col justify-between gap-4 rounded-[var(--ylf-radius)] border p-4"
        :class="detectedPlatform === card.id ? 'is-recommended' : 'border-[var(--ui-border-muted)] bg-[var(--ui-bg-elevated)]/45'"
      >
        <div class="space-y-2.5">
          <div class="flex items-start justify-between gap-2">
            <span
              class="download-card__icon"
              :class="`download-card__icon--${card.id}`"
              aria-hidden="true"
            >
              <Icon :name="card.icon" class="size-4.5" />
            </span>
            <div class="flex flex-wrap items-center justify-end gap-1.5">
              <span v-if="card.topMeta" class="text-[11px] text-dimmed">
                {{ card.topMeta }}
              </span>
              <span
                v-if="detectedPlatform === card.id"
                class="download-card__current rounded-full px-2 py-0.5 text-[11px] font-medium"
              >
                当前设备
              </span>
              <span
                v-else-if="card.showLiveDot"
                class="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
              >
                <span class="size-1.5 rounded-full bg-current" aria-hidden="true" />
                立即可用
              </span>
            </div>
          </div>

          <div>
            <div v-if="card.tag" class="flex flex-wrap items-center gap-1.5">
              <h3 class="text-sm font-semibold text-highlighted">
                {{ card.title }}
              </h3>
              <span class="text-[11px] text-dimmed">{{ card.tag }}</span>
            </div>
            <h3 v-else class="text-sm font-semibold text-highlighted">
              {{ card.title }}
            </h3>
            <p class="mt-1 text-xs leading-relaxed text-muted">
              {{ card.description }}
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 pt-1">
          <template v-if="card.actions.length">
            <AppButton
              v-for="action in card.actions"
              :key="action.href + action.label"
              :href="action.href"
              target="_blank"
              rel="noopener noreferrer"
              size="sm"
              block
              :color="action.color"
              :variant="action.variant"
              :icon="action.icon"
              :trailing="action.trailing"
              :label="action.label"
            />
          </template>
          <div
            v-else-if="card.status"
            class="download-card__status"
          >
            <span
              class="size-1.5 shrink-0 rounded-full"
              :class="card.status.amber ? 'bg-amber-500 dark:bg-amber-400' : 'bg-[var(--ui-text-dimmed)]'"
              aria-hidden="true"
            />
            <span>{{ card.status.text }}</span>
          </div>
        </div>
      </article>
    </div>

    <!-- Open-source GitHub Releases -->
    <div
      v-if="clients.githubReleasesUrl"
      class="flex flex-col gap-2.5 rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg-elevated)]/30 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div class="flex min-w-0 items-center gap-2.5">
        <Icon name="i-ri-github-fill" class="size-4 shrink-0 text-highlighted" aria-hidden="true" />
        <p class="text-xs text-muted">
          <strong class="font-medium text-highlighted">开源发行版与安装包</strong>
          <span class="mx-1.5 text-dimmed" aria-hidden="true">·</span>
          {{ clients.releasesDescription || '查看公开版本发布日志、源码归档与 Android 独立安装产物' }}
        </p>
      </div>

      <AppButton
        :href="clients.githubReleasesUrl"
        target="_blank"
        rel="noopener noreferrer"
        size="sm"
        color="neutral"
        variant="ghost"
        icon="i-lucide-package"
        trailing-icon="i-lucide-arrow-up-right"
        label="GitHub Releases"
        class="shrink-0 self-start sm:self-auto"
      />
    </div>
  </section>
</template>

<style scoped>
.download-card {
  --platform-android: #15803d;
  transition:
    border-color var(--ylf-duration-fast) var(--ylf-ease-standard),
    box-shadow var(--ylf-duration-fast) var(--ylf-ease-standard),
    transform var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.dark .download-card {
  --platform-android: #34d399;
}

.download-card__icon {
  display: flex;
  width: 2.25rem;
  height: 2.25rem;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: var(--ylf-radius-sm);
  border: 1px solid var(--ui-border-muted);
  background: var(--ui-bg-elevated);
  color: var(--ui-text-highlighted);
}

.download-card__icon--web {
  border-color: color-mix(in srgb, var(--app-accent, var(--ui-primary)) 24%, var(--ui-border-muted));
  background: color-mix(in srgb, var(--app-accent, var(--ui-primary)) 12%, var(--ui-bg-elevated));
  color: var(--app-accent, var(--ui-primary));
}

.download-card__icon--ios,
.download-card__icon--macos {
  border-color: color-mix(in srgb, var(--ui-text-highlighted) 16%, var(--ui-border-muted));
  background: color-mix(in srgb, var(--ui-text-highlighted) 7%, var(--ui-bg-elevated));
  color: var(--ui-text-highlighted);
}

.download-card__icon--windows {
  border-color: color-mix(in srgb, #0284c7 24%, var(--ui-border-muted));
  background: color-mix(in srgb, #0284c7 12%, var(--ui-bg-elevated));
  color: #0284c7;
}

.dark .download-card__icon--windows {
  color: #38bdf8;
}

.download-card__icon--linux {
  border-color: color-mix(in srgb, #d97706 24%, var(--ui-border-muted));
  background: color-mix(in srgb, #d97706 12%, var(--ui-bg-elevated));
  color: #d97706;
}

.dark .download-card__icon--linux {
  color: #fbbf24;
}

.download-card__icon--android {
  border-color: color-mix(in srgb, var(--platform-android) 24%, var(--ui-border-muted));
  background: color-mix(in srgb, var(--platform-android) 12%, var(--ui-bg-elevated));
  color: var(--platform-android);
}

.download-card__status {
  display: flex;
  width: 100%;
  min-height: 2rem;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  border-radius: var(--ylf-radius-sm);
  border: 1px dashed var(--ui-border);
  background: color-mix(in srgb, var(--ui-bg-elevated) 60%, transparent);
  padding: 0.375rem 0.75rem;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--ui-text-muted);
}

.download-card.is-recommended {
  border-color: color-mix(in srgb, var(--app-accent, var(--ui-primary)) 45%, var(--ui-border));
  background: linear-gradient(
    160deg,
    color-mix(in srgb, var(--app-accent, var(--ui-primary)) 7%, var(--ui-bg-elevated)),
    var(--ui-bg-elevated)
  );
  box-shadow: 0 12px 28px -20px color-mix(in srgb, var(--app-accent, var(--ui-primary)) 45%, transparent);
}

.download-card__current {
  background: color-mix(in srgb, var(--app-accent, var(--ui-primary)) 12%, transparent);
  color: var(--app-accent, var(--ui-primary));
}

@media (hover: hover) and (pointer: fine) {
  .download-card:hover {
    transform: translateY(-2px);
    border-color: color-mix(in srgb, var(--app-accent, var(--ui-primary)) 32%, var(--ui-border));
  }
}

@media (prefers-reduced-motion: reduce) {
  .download-card {
    transition: none;
  }

  .download-card:hover {
    transform: none;
  }
}
</style>
