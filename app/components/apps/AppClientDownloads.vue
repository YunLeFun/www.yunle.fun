<script setup lang="ts">
import type { AppDetailMeta, ClientDownloadAsset } from '~/utils/app-detail'
import { getAppChangelogSource } from '#shared/utils/app-changelog'
import { todoWindowsDownloads, todoWindowsFallback, todoWindowsFallbackVersion } from '#shared/utils/todo-windows'
import { useSaierWindowsRelease } from '~/composables/useSaierWindowsRelease'
import { getAppChangelogPath } from '~/utils/appRoutes'
import { saierMacosFallback, saierWindowsFallback } from '~/utils/saier-release'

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
  variant?: 'outline'
}

interface PlatformDownloadCard {
  id: PlatformId
  title: string
  tag?: string
  icon: string
  topMeta?: string | null
  description: string
  actions: PlatformAction[]
}

const clients = computed(() => props.meta.clients)
const saierRelease = useSaierWindowsRelease(() =>
  props.meta.landing?.slug === 'saier'
  && clients.value.windowsAssets.length === 0
  && clients.value.macosAssets.length === 0
  && (clients.value.windowsInstallerUrl === saierWindowsFallback.installer
    || clients.value.macosDmgUrl === saierMacosFallback),
)
const saierWindows = computed(() =>
  saierRelease.value && clients.value.windowsAssets.length === 0 && clients.value.windowsInstallerUrl === saierWindowsFallback.installer
    ? saierRelease.value
    : null,
)
const saierMacos = computed(() =>
  saierRelease.value?.macosDmg && clients.value.macosAssets.length === 0 && clients.value.macosDmgUrl === saierMacosFallback
    ? { dmgUrl: saierRelease.value.macosDmg, version: saierRelease.value.version }
    : null,
)
const officialTodo = computed(() => props.meta.landing?.slug === 'todo'
  && clients.value.windowsAssets.length === 0
  && clients.value.windowsInstallerUrl === todoWindowsFallback.installerUrl
  && clients.value.windowsArm64Url === todoWindowsFallback.arm64Url)
const { data: todoRelease } = useAsyncData('todo-windows-release', async () => {
  if (!officialTodo.value)
    return { version: todoWindowsFallbackVersion }
  return $fetch('/api/todo-windows', { timeout: 4000, retry: 0 }).catch(() => ({ version: todoWindowsFallbackVersion }))
}, { watch: [officialTodo], immediate: officialTodo.value })
const todoWindows = computed(() => {
  if (!officialTodo.value)
    return null
  const version = todoRelease.value?.version ?? todoWindowsFallbackVersion
  return { version, ...todoWindowsDownloads(version) }
})

const platformCards = computed<PlatformDownloadCard[]>(() => {
  const cards: PlatformDownloadCard[] = []
  const c = clients.value

  if (c.hasWebClient && props.meta.primaryUrl) {
    cards.push({
      id: 'web',
      title: 'Web 网页版',
      tag: c.webBadgeLabel || 'PWA',
      icon: 'i-lucide-globe',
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

  function formatVersionMeta(minVersion: string | null, version: string | null | undefined, statusLabel: string | null, hasActions: boolean) {
    const cleanVer = version ? `v${version.replace(/^v/i, '')}` : null
    const combined = [minVersion, cleanVer].filter(Boolean).join(' · ')
    if (combined)
      return combined
    return !hasActions ? statusLabel : null
  }

  function pushManifestAssets(actions: PlatformAction[], assets: ClientDownloadAsset[], hadStoreAction: boolean) {
    assets.forEach((asset, index) => {
      const secondary = hadStoreAction || index > 0
      actions.push({
        href: asset.url,
        label: asset.label,
        icon: asset.kind === 'portable' || asset.kind === 'zip' ? 'i-lucide-package' : 'i-lucide-download',
        color: secondary ? 'neutral' : undefined,
        variant: secondary ? 'outline' : undefined,
      })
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
        color: c.iosAppStoreUrl ? 'neutral' : undefined,
        variant: c.iosAppStoreUrl ? 'outline' : undefined,
      })
    }
    cards.push({
      id: 'ios',
      title: 'iOS / iPadOS',
      icon: 'i-ri-apple-fill',
      topMeta: formatVersionMeta(c.iosMinimumVersion, null, c.iosStatusLabel, actions.length > 0),
      description: c.iosDescription || `${props.appName} 原生 iOS / iPadOS 客户端`,
      actions,
    })
  }

  if (c.hasAndroidClient) {
    const actions: PlatformAction[] = []
    if (c.androidAssets.length > 0)
      pushManifestAssets(actions, c.androidAssets, false)
    else if (c.androidApkUrl)
      actions.push({ href: c.androidApkUrl, label: '下载 APK', icon: 'i-lucide-download' })
    cards.push({
      id: 'android',
      title: 'Android',
      icon: 'i-ri-android-fill',
      topMeta: formatVersionMeta(c.androidMinimumVersion, c.androidVersion, c.androidStatusLabel, actions.length > 0),
      description: c.androidDescription || `${props.appName} 原生 Android 客户端`,
      actions,
    })
  }

  const windowsVersion = c.windowsVersion ?? todoWindows.value?.version ?? saierWindows.value?.version
  const desktopSpecs: Array<{
    enabled: boolean
    id: 'macos' | 'windows' | 'linux'
    title: string
    icon: string
    storeUrl?: string | null
    assets: ClientDownloadAsset[]
    url: string | null
    defaultActionLabel: string
    minVersion: string | null
    version: string | null | undefined
    statusLabel: string | null
    description: string | null
    defaultDescription: string
  }> = [
    {
      enabled: c.hasMacosClient,
      id: 'macos',
      title: 'macOS',
      icon: 'i-ri-finder-fill',
      storeUrl: c.macosAppStoreUrl,
      assets: c.macosAssets,
      url: saierMacos.value?.dmgUrl ?? c.macosDmgUrl,
      defaultActionLabel: c.macosActionLabel || '下载 macOS DMG',
      minVersion: c.macosMinimumVersion,
      version: c.macosVersion ?? saierMacos.value?.version,
      statusLabel: c.macosStatusLabel,
      description: c.macosDescription,
      defaultDescription: `${props.appName} 原生 macOS 客户端`,
    },
    {
      enabled: c.hasWindowsClient,
      id: 'windows',
      title: 'Windows',
      icon: 'i-ri-windows-fill',
      storeUrl: c.windowsStoreUrl,
      assets: c.windowsAssets,
      url: todoWindows.value?.installerUrl ?? saierWindows.value?.installer ?? c.windowsInstallerUrl,
      defaultActionLabel: c.windowsActionLabel || '下载 Windows 安装包',
      minVersion: c.windowsMinimumVersion,
      version: windowsVersion,
      statusLabel: c.windowsStatusLabel,
      description: c.windowsDescription,
      defaultDescription: `${props.appName} 原生 Windows 客户端`,
    },
    {
      enabled: c.hasLinuxClient,
      id: 'linux',
      title: 'Linux',
      icon: 'i-lucide-terminal',
      assets: c.linuxAssets,
      url: c.linuxPackageUrl,
      defaultActionLabel: c.linuxActionLabel || '下载 Linux 安装包',
      minVersion: c.linuxMinimumVersion,
      version: c.linuxVersion,
      statusLabel: c.linuxStatusLabel,
      description: c.linuxDescription,
      defaultDescription: `${props.appName} 原生 Linux 客户端`,
    },
  ]

  for (const spec of desktopSpecs) {
    if (!spec.enabled)
      continue
    const actions: PlatformAction[] = []
    if (spec.storeUrl) {
      actions.push({
        href: spec.storeUrl,
        label: spec.id === 'macos' ? 'Mac App Store' : 'Microsoft Store',
        icon: 'i-lucide-arrow-up-right',
        trailing: true,
      })
    }
    if (spec.assets.length > 0) {
      pushManifestAssets(actions, spec.assets, Boolean(spec.storeUrl))
    }
    else {
      if (spec.url) {
        actions.push({
          href: spec.url,
          label: spec.defaultActionLabel,
          icon: 'i-lucide-download',
          variant: spec.storeUrl ? 'outline' : undefined,
        })
      }
      if (spec.id === 'windows' && c.windowsArm64Url) {
        actions.push({
          href: todoWindows.value?.arm64Url ?? c.windowsArm64Url,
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
    }
    cards.push({
      id: spec.id,
      title: spec.title,
      icon: spec.icon,
      topMeta: formatVersionMeta(spec.minVersion, spec.version, spec.statusLabel, actions.length > 0),
      description: spec.description || spec.defaultDescription,
      actions,
    })
  }

  for (const card of cards) {
    if (card.topMeta?.startsWith(`${card.title} `))
      card.topMeta = card.topMeta.slice(card.title.length + 1)
  }
  return cards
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
  detectedPlatform.value = detectVisitorOs()
})
</script>

<template>
  <section id="downloads" aria-labelledby="downloads-title" class="scroll-mt-24 space-y-4">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="downloads-title" class="app-detail-label mb-0!">
        客户端下载
      </h2>
      <span class="text-xs text-dimmed">
        {{ meta.landing?.clientsSubtitle || '按设备选择合适的客户端版本' }}
      </span>
    </div>

    <div class="download-list overflow-hidden rounded-[var(--ylf-radius)] border border-default">
      <article
        v-for="card in platformCards"
        :key="card.id"
        :data-platform="card.id"
        class="download-row min-w-0"
        :class="{ 'is-current': detectedPlatform === card.id }"
      >
        <span class="platform-icon" aria-hidden="true">
          <Icon :name="card.icon" class="size-6" />
        </span>
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 class="text-[15px] font-semibold text-highlighted">
              {{ card.title }}
            </h3>
            <span v-if="card.topMeta || card.tag" class="text-xs text-muted">
              {{ card.topMeta || card.tag }}
            </span>
            <span v-if="detectedPlatform === card.id" class="inline-flex items-center gap-1 text-xs font-medium text-primary">
              <Icon name="i-lucide-circle-check" class="size-3.5" aria-hidden="true" />
              当前设备
            </span>
          </div>
          <p class="mt-1 text-xs leading-relaxed text-muted">
            {{ card.description }}
          </p>
        </div>

        <div class="download-actions flex flex-col gap-2">
          <AppButton
            v-for="action in card.actions"
            :key="action.href + action.label"
            :href="action.href"
            target="_blank"
            rel="noopener noreferrer"
            size="sm"
            class="min-h-10 sm:min-h-9"
            :color="action.color || (detectedPlatform === card.id ? 'primary' : 'neutral')"
            :variant="action.variant || (detectedPlatform === card.id ? 'solid' : 'outline')"
            :icon="action.icon"
            :trailing="action.trailing"
            :label="action.label"
          />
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

      <div class="flex shrink-0 flex-wrap items-center gap-2 self-start sm:self-auto">
        <AppButton
          v-if="meta.landing && getAppChangelogSource(meta.landing.slug)"
          :to="getAppChangelogPath(meta.landing.slug)"
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-lucide-scroll-text"
          label="更新日志"
        />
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
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.download-list {
  container-type: inline-size;
}

.download-row {
  --logo: var(--ui-text-highlighted);
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) minmax(10.75rem, auto);
  align-items: center;
  gap: 0.875rem;
  padding: 1.125rem;
}

.download-row + .download-row {
  border-top: 1px solid var(--ui-border-muted);
}

.download-row[data-platform='web'] {
  --logo: var(--ui-primary);
}

.download-row[data-platform='macos'] {
  --logo: light-dark(#1267cf, #78beff);
}

.download-row[data-platform='windows'] {
  --logo: light-dark(#0078c8, #38bdf8);
}

.download-row[data-platform='android'] {
  --logo: light-dark(#15803d, #34d399);
}

.platform-icon {
  display: grid;
  width: 2.75rem;
  height: 2.75rem;
  place-items: center;
  color: var(--logo);
  background: color-mix(in srgb, currentColor 10%, transparent);
  border-radius: 30%;
}

.download-row:focus-within,
.download-row:hover {
  background: var(--ui-bg-muted);
}

.download-row.is-current {
  background: color-mix(in srgb, var(--app-accent) 7%, transparent);
  box-shadow: inset 3px 0 var(--app-accent);
}

@container (max-width: 32rem) {
  .download-row {
    grid-template-columns: auto minmax(0, 1fr);
    align-items: start;
    padding: 1rem;
    gap: 0.75rem;
  }

  .download-actions {
    grid-column: 1 / -1;
  }
}
</style>
