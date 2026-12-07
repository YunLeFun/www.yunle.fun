<script setup lang="ts">
import type { AppDetailMeta } from '~/utils/app-detail'

const props = defineProps<{
  meta: AppDetailMeta
  appName: string
}>()

const clients = computed(() => props.meta.clients)
const hasIosUrls = computed(() => Boolean(clients.value.iosAppStoreUrl || clients.value.iosTestFlightUrl))
</script>

<template>
  <section id="downloads" aria-labelledby="downloads-title" class="space-y-4">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="downloads-title" class="app-detail-label mb-0!">
        客户端下载
      </h2>
      <span class="text-xs text-dimmed">
        跨端数据与云乐坊账号实时同步
      </span>
    </div>

    <div class="divide-y divide-[var(--ui-border-muted)] border-y border-[var(--ui-border-muted)]">
      <!-- iOS / iPadOS -->
      <div class="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex min-w-0 items-start gap-3">
          <span
            class="flex size-9 shrink-0 items-center justify-center rounded-[var(--ylf-radius-sm)] bg-[var(--ui-bg-elevated)] text-highlighted ring-1 ring-[var(--ui-border-muted)]"
            aria-hidden="true"
          >
            <Icon name="i-ri-apple-fill" class="size-4.5" />
          </span>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm font-medium text-highlighted">iOS / iPadOS</span>
              <span v-if="clients.iosMinimumVersion" class="text-xs text-dimmed">
                {{ clients.iosMinimumVersion }}
              </span>
            </div>
            <p class="mt-0.5 text-xs text-muted">
              {{ appName }} 原生 SwiftUI 客户端，支持交互式桌面/锁屏小组件与快捷指令
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 sm:shrink-0">
          <template v-if="hasIosUrls">
            <AppButton
              v-if="clients.iosAppStoreUrl"
              :href="clients.iosAppStoreUrl"
              target="_blank"
              rel="noopener noreferrer"
              size="sm"
              icon="i-lucide-download"
              label="App Store"
            />
            <AppButton
              v-if="clients.iosTestFlightUrl"
              :href="clients.iosTestFlightUrl"
              target="_blank"
              rel="noopener noreferrer"
              size="sm"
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
      </div>

      <!-- Android -->
      <div class="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex min-w-0 items-start gap-3">
          <span
            class="flex size-9 shrink-0 items-center justify-center rounded-[var(--ylf-radius-sm)] bg-[var(--ui-bg-elevated)] text-highlighted ring-1 ring-[var(--ui-border-muted)]"
            aria-hidden="true"
          >
            <Icon name="i-ri-android-fill" class="size-4.5" />
          </span>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm font-medium text-highlighted">Android</span>
              <span v-if="clients.androidMinimumVersion" class="text-xs text-dimmed">
                {{ clients.androidMinimumVersion }}
              </span>
            </div>
            <p class="mt-0.5 text-xs text-muted">
              原生 Jetpack Compose 客户端，支持 3 款可拉伸 Glance 桌面小组件与本地提醒
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 sm:shrink-0">
          <AppButton
            v-if="clients.androidApkUrl"
            :href="clients.androidApkUrl"
            target="_blank"
            rel="noopener noreferrer"
            size="sm"
            icon="i-lucide-download"
            label="下载最新 APK"
          />
          <AppButton
            v-else-if="clients.githubReleasesUrl"
            :href="clients.githubReleasesUrl"
            target="_blank"
            rel="noopener noreferrer"
            size="sm"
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
      </div>

      <!-- Open-source GitHub Releases -->
      <div
        v-if="clients.githubReleasesUrl"
        class="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="flex min-w-0 items-start gap-3">
          <span
            class="flex size-9 shrink-0 items-center justify-center rounded-[var(--ylf-radius-sm)] bg-[var(--ui-bg-elevated)] text-highlighted ring-1 ring-[var(--ui-border-muted)]"
            aria-hidden="true"
          >
            <Icon name="i-ri-github-fill" class="size-4.5" />
          </span>
          <div class="min-w-0">
            <span class="text-sm font-medium text-highlighted">开源发行版与安装包</span>
            <p class="mt-0.5 text-xs text-muted">
              查看公开版本发布日志、源码归档与 Android 独立安装产物
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 sm:shrink-0">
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
    </div>
  </section>
</template>
