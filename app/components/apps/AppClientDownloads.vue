<script setup lang="ts">
import type { AppDetailMeta } from '~/utils/app-detail'

const props = defineProps<{
  meta: AppDetailMeta
  appName: string
}>()

const clients = computed(() => props.meta.clients)
const hasIosUrls = computed(() => Boolean(clients.value.iosAppStoreUrl || clients.value.iosTestFlightUrl))

const detectedPlatform = shallowRef<'web' | 'ios' | 'android' | null>(null)

onMounted(() => {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  if (/iphone|ipad|ipod/i.test(ua))
    detectedPlatform.value = 'ios'
  else if (/android/i.test(ua))
    detectedPlatform.value = 'android'
  else
    detectedPlatform.value = 'web'
})
</script>

<template>
  <section id="downloads" aria-labelledby="downloads-title" class="scroll-mt-24 space-y-4">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="downloads-title" class="app-detail-label mb-0!">
        客户端下载
      </h2>
      <span class="text-xs text-dimmed">
        跨端数据与云乐坊账号实时同步
      </span>
    </div>

    <div class="grid gap-3 sm:grid-cols-3">
      <!-- Web 网页版 -->
      <article
        class="download-card flex flex-col justify-between gap-4 rounded-[var(--ylf-radius)] border p-4"
        :class="detectedPlatform === 'web' ? 'is-recommended' : 'border-[var(--ui-border-muted)] bg-[var(--ui-bg-elevated)]/45'"
      >
        <div class="space-y-2.5">
          <div class="flex items-start justify-between gap-2">
            <span
              class="flex size-9 shrink-0 items-center justify-center rounded-[var(--ylf-radius-sm)] bg-[var(--ui-bg-elevated)] text-highlighted ring-1 ring-[var(--ui-border-muted)]"
              aria-hidden="true"
            >
              <Icon name="i-lucide-globe" class="size-4.5" />
            </span>
            <span
              v-if="detectedPlatform === 'web'"
              class="download-card__current rounded-full px-2 py-0.5 text-[11px] font-medium"
            >
              当前设备
            </span>
            <span
              v-else
              class="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
            >
              <span class="size-1.5 rounded-full bg-current" aria-hidden="true" />
              立即可用
            </span>
          </div>

          <div>
            <div class="flex flex-wrap items-center gap-1.5">
              <h3 class="text-sm font-semibold text-highlighted">
                Web 网页版
              </h3>
              <span class="text-[11px] text-dimmed">PWA</span>
            </div>
            <p class="mt-1 text-xs leading-relaxed text-muted">
              无需安装打开即用，支持桌面 PWA 窗口化与离线存储
            </p>
          </div>
        </div>

        <div class="pt-1">
          <AppButton
            v-if="meta.primaryUrl"
            :href="meta.primaryUrl"
            target="_blank"
            rel="noopener noreferrer"
            size="sm"
            block
            icon="i-lucide-arrow-up-right"
            trailing
            label="打开网页版"
          />
        </div>
      </article>

      <!-- iOS / iPadOS -->
      <article
        class="download-card flex flex-col justify-between gap-4 rounded-[var(--ylf-radius)] border p-4"
        :class="detectedPlatform === 'ios' ? 'is-recommended' : 'border-[var(--ui-border-muted)] bg-[var(--ui-bg-elevated)]/45'"
      >
        <div class="space-y-2.5">
          <div class="flex items-start justify-between gap-2">
            <span
              class="flex size-9 shrink-0 items-center justify-center rounded-[var(--ylf-radius-sm)] bg-[var(--ui-bg-elevated)] text-highlighted ring-1 ring-[var(--ui-border-muted)]"
              aria-hidden="true"
            >
              <Icon name="i-ri-apple-fill" class="size-4.5" />
            </span>
            <span
              v-if="detectedPlatform === 'ios'"
              class="download-card__current rounded-full px-2 py-0.5 text-[11px] font-medium"
            >
              当前设备
            </span>
            <span v-else-if="clients.iosMinimumVersion" class="text-[11px] text-dimmed">
              {{ clients.iosMinimumVersion }}
            </span>
          </div>

          <div>
            <h3 class="text-sm font-semibold text-highlighted">
              iOS / iPadOS
            </h3>
            <p class="mt-1 text-xs leading-relaxed text-muted">
              {{ appName }} 原生 SwiftUI，支持桌面/锁屏小组件与快捷指令
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 pt-1">
          <template v-if="hasIosUrls">
            <AppButton
              v-if="clients.iosAppStoreUrl"
              :href="clients.iosAppStoreUrl"
              target="_blank"
              rel="noopener noreferrer"
              size="sm"
              block
              icon="i-lucide-download"
              label="App Store"
            />
            <AppButton
              v-if="clients.iosTestFlightUrl"
              :href="clients.iosTestFlightUrl"
              target="_blank"
              rel="noopener noreferrer"
              size="sm"
              block
              :color="clients.iosAppStoreUrl ? 'neutral' : 'primary'"
              :variant="clients.iosAppStoreUrl ? 'outline' : 'solid'"
              icon="i-lucide-flask-conical"
              label="TestFlight"
            />
          </template>
          <AppBadge
            v-else
            label="即将上线"
            color="neutral"
            variant="outline"
            size="sm"
          />
        </div>
      </article>

      <!-- Android -->
      <article
        class="download-card flex flex-col justify-between gap-4 rounded-[var(--ylf-radius)] border p-4"
        :class="detectedPlatform === 'android' ? 'is-recommended' : 'border-[var(--ui-border-muted)] bg-[var(--ui-bg-elevated)]/45'"
      >
        <div class="space-y-2.5">
          <div class="flex items-start justify-between gap-2">
            <span
              class="flex size-9 shrink-0 items-center justify-center rounded-[var(--ylf-radius-sm)] bg-[var(--ui-bg-elevated)] text-highlighted ring-1 ring-[var(--ui-border-muted)]"
              aria-hidden="true"
            >
              <Icon name="i-ri-android-fill" class="size-4.5" />
            </span>
            <span
              v-if="detectedPlatform === 'android'"
              class="download-card__current rounded-full px-2 py-0.5 text-[11px] font-medium"
            >
              当前设备
            </span>
            <span v-else-if="clients.androidMinimumVersion" class="text-[11px] text-dimmed">
              {{ clients.androidMinimumVersion }}
            </span>
          </div>

          <div>
            <h3 class="text-sm font-semibold text-highlighted">
              Android
            </h3>
            <p class="mt-1 text-xs leading-relaxed text-muted">
              原生 Jetpack Compose，支持 3 款 Glance 小组件与本地提醒
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 pt-1">
          <AppButton
            v-if="clients.androidApkUrl"
            :href="clients.androidApkUrl"
            target="_blank"
            rel="noopener noreferrer"
            size="sm"
            block
            icon="i-lucide-download"
            label="下载最新 APK"
          />
          <AppButton
            v-else-if="clients.githubReleasesUrl"
            :href="clients.githubReleasesUrl"
            target="_blank"
            rel="noopener noreferrer"
            size="sm"
            block
            color="neutral"
            variant="outline"
            icon="i-lucide-package"
            label="前往 Releases 获取"
          />
          <AppBadge
            v-else
            label="即将上线"
            color="neutral"
            variant="outline"
            size="sm"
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
          查看公开版本发布日志、源码归档与 Android 独立安装产物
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
  transition:
    border-color var(--ylf-duration-fast) var(--ylf-ease-standard),
    box-shadow var(--ylf-duration-fast) var(--ylf-ease-standard),
    transform var(--ylf-duration-fast) var(--ylf-ease-standard);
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
