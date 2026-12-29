<script setup lang="ts">
import type { AppChangelogEntryPlatform, AppChangelogPlatform, AppChangelogResponse } from '#shared/utils/app-changelog'
import type { ClientReleaseManifest } from '#shared/utils/client-release-manifest'
import type { AppRecord } from '~/types/app'
import { APP_CHANGELOG_PLATFORM_LABELS, getAppChangelogSource } from '#shared/utils/app-changelog'
import { isValidReleasePrefix } from '#shared/utils/client-release-manifest'
import { getAppLandingConfig, getAppLandingFallbackRecord, resolveLandingClientOverrides } from '~/config/app-landings'
import { resolveAppDetailMeta } from '~/utils/app-detail'
import { getOfficialEntryPath } from '~/utils/appRoutes'

const route = useRoute()
const config = useRuntimeConfig()
const { getAppBySlug } = useApps()
const slug = computed(() => String(route.params.slug ?? '').trim().toLowerCase())
const source = computed(() => getAppChangelogSource(slug.value))
const landing = computed(() => getAppLandingConfig(slug.value))

if (!source.value)
  throw createError({ statusCode: 404, statusMessage: '未找到该应用的更新日志' })

const appSource = source.value
const detailPath = computed(() => getOfficialEntryPath(appSource.slug))

const { data: liveApp } = await useAsyncData<AppRecord | null>(
  () => `app-changelog-record:${appSource.slug}`,
  async () => {
    try {
      const found = await getAppBySlug(appSource.slug)
      if (found)
        return found
    }
    catch {}
    return getAppLandingFallbackRecord(appSource.slug)
  },
)

const { data: releaseManifest } = await useAsyncData<ClientReleaseManifest | null>(
  () => `app-changelog-release:${appSource.slug}:${liveApp.value?.isOfficial ? liveApp.value.clients?.releasePrefix || 'none' : 'none'}`,
  async () => {
    const record = liveApp.value
    const prefix = record?.isOfficial === true && isValidReleasePrefix(record.clients?.releasePrefix)
      ? record.clients!.releasePrefix!
      : null
    if (!prefix)
      return null
    const res = await $fetch<{ manifest: ClientReleaseManifest }>(`/api/apps-platform/releases/${encodeURIComponent(prefix)}`, {
      timeout: 4000,
      retry: 0,
    }).catch(() => null)
    if (!res?.manifest || res.manifest.product !== prefix)
      return null
    return res.manifest
  },
)

const hasNativeDownloads = computed(() => {
  const record = liveApp.value ?? getAppLandingFallbackRecord(appSource.slug)
  if (!record)
    return false
  const overrides = resolveLandingClientOverrides(appSource.slug, config.public as Record<string, unknown>)
  const meta = resolveAppDetailMeta(record, {
    clientOverrides: overrides,
    releaseManifest: releaseManifest.value,
  })
  return meta.clients.hasNativeClients
})
const activePlatform = ref<AppChangelogPlatform>('all')

const { data } = await useAsyncData<AppChangelogResponse>(
  () => `app-changelog:${appSource.slug}`,
  () => $fetch<AppChangelogResponse>('/api/app-changelog', {
    query: { slug: appSource.slug },
  }),
)

const entries = computed(() => data.value?.entries ?? [])
const isDegraded = computed(() => Boolean(data.value?.degraded))

const availablePlatforms = computed<Array<{ id: AppChangelogPlatform, label: string, count: number }>>(() => {
  const counts = new Map<AppChangelogEntryPlatform, number>()
  for (const entry of entries.value) {
    for (const platform of entry.platforms)
      counts.set(platform, (counts.get(platform) ?? 0) + 1)
  }

  const order: AppChangelogEntryPlatform[] = ['ios', 'macos', 'android', 'windows', 'web', 'general']
  const items: Array<{ id: AppChangelogPlatform, label: string, count: number }> = [
    { id: 'all', label: APP_CHANGELOG_PLATFORM_LABELS.all, count: entries.value.length },
  ]
  for (const platform of order) {
    const count = counts.get(platform)
    if (count && count > 0)
      items.push({ id: platform, label: APP_CHANGELOG_PLATFORM_LABELS[platform], count })
  }
  return items
})

const filteredEntries = computed(() => {
  if (activePlatform.value === 'all')
    return entries.value
  return entries.value.filter(entry => entry.platforms.includes(activePlatform.value as AppChangelogEntryPlatform))
})

const title = `${appSource.appName} 更新日志`
const description = `自动同步 ${appSource.githubRepo} 的版本发布记录，涵盖待发布与已发布说明，并保留 GitHub Releases 直跳。`

useSeoMeta({
  title,
  ogTitle: `${title} - 云乐坊`,
  description,
  ogDescription: description,
})
</script>

<template>
  <AppContainer
    class="py-8 sm:py-10"
    :style="landing?.accent ? { '--app-accent': landing.accent } : undefined"
  >
    <div class="mx-auto flex max-w-4xl flex-col gap-6 sm:gap-8">
      <SubpageHero
        :title="title"
        :description="description"
        :back="detailPath"
        :back-label="`返回 ${appSource.appName}`"
      >
        <template #trailing>
          <AppButton
            :href="appSource.githubReleasesUrl"
            target="_blank"
            rel="noopener noreferrer"
            color="neutral"
            variant="ghost"
            size="sm"
            icon="i-ri-github-fill"
            trailing-icon="i-lucide-arrow-up-right"
            label="GitHub Releases"
            class="ylf-glass-btn shrink-0"
          />
        </template>
      </SubpageHero>

      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          v-if="availablePlatforms.length > 1"
          class="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="按平台筛选更新日志"
        >
          <AppButton
            v-for="item in availablePlatforms"
            :key="item.id"
            size="sm"
            :color="activePlatform === item.id ? 'primary' : 'neutral'"
            :variant="activePlatform === item.id ? 'soft' : 'outline'"
            @click="activePlatform = item.id"
          >
            {{ item.label }}
            <span class="ml-1 tabular-nums opacity-70">{{ item.count }}</span>
          </AppButton>
        </div>
        <div v-else />

        <div class="flex flex-wrap items-center gap-2">
          <AppButton
            v-if="hasNativeDownloads"
            :to="`${detailPath}#downloads`"
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-download"
            label="下载客户端"
          />
          <AppButton
            :href="appSource.githubReleasesUrl"
            target="_blank"
            rel="noopener noreferrer"
            color="neutral"
            variant="ghost"
            size="sm"
            icon="i-ri-github-fill"
            trailing-icon="i-lucide-arrow-up-right"
            label="GitHub Releases"
          />
        </div>
      </div>

      <div v-if="!isDegraded && filteredEntries.length > 0">
        <AppChangelogVersion
          v-for="(entry, index) in filteredEntries"
          :key="entry.id"
          class="ylf-rise"
          :style="{ '--i': Math.min(index + 1, 8) }"
          :title="entry.title"
          :date="entry.date ?? (entry.upcoming ? '待发布' : undefined)"
          :latest="index === 0 && activePlatform === 'all'"
        >
          <template #body>
            <div class="mb-3 flex flex-wrap items-center gap-2">
              <AppBadge
                v-for="platform in entry.platforms"
                :key="platform"
                color="neutral"
                variant="outline"
                size="xs"
                :label="APP_CHANGELOG_PLATFORM_LABELS[platform]"
              />
              <AppBadge
                v-if="entry.upcoming"
                color="info"
                variant="soft"
                size="xs"
                label="待发布 / TestFlight"
              />
              <span
                v-if="entry.tag"
                class="rounded bg-[var(--ui-bg-muted)] px-1.5 py-0.5 font-mono text-xs text-muted"
              >
                {{ entry.tag }}
              </span>
              <a
                :href="entry.url"
                target="_blank"
                rel="noopener noreferrer"
                class="ml-auto inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-highlighted"
              >
                在 GitHub 查看
                <Icon name="i-lucide-arrow-up-right" class="size-3.5" aria-hidden="true" />
              </a>
            </div>

            <ul v-if="entry.bullets.length > 0" class="list-disc space-y-1.5 pl-5 text-sm leading-6 text-foreground">
              <li v-for="(bullet, bulletIndex) in entry.bullets" :key="bulletIndex">
                {{ bullet }}
              </li>
            </ul>
            <p v-else class="text-sm text-muted">
              暂无摘要，请
              <a
                :href="entry.url"
                target="_blank"
                rel="noopener noreferrer"
                class="underline underline-offset-2 hover:text-highlighted"
              >
                前往 GitHub 查看完整说明
              </a>
              。
            </p>
          </template>
        </AppChangelogVersion>
      </div>

      <section
        v-else
        class="flex flex-col items-center gap-4 rounded-[var(--ylf-radius-lg)] border border-default bg-[var(--ylf-surface)] px-6 py-12 text-center"
      >
        <Icon name="i-lucide-scroll-text" class="size-8 text-muted" aria-hidden="true" />
        <div class="space-y-1">
          <h2 class="text-base font-semibold text-highlighted">
            {{ isDegraded ? '暂时无法同步最新更新日志' : '当前筛选下暂无更新记录' }}
          </h2>
          <p class="text-sm text-muted">
            {{ isDegraded
              ? '上游更新源暂时不可用，你可以直接前往 GitHub Releases 查看全部版本说明与安装包。'
              : '切换平台筛选，或直接前往 GitHub Releases 查看完整发布历史。' }}
          </p>
        </div>
        <div class="flex flex-wrap items-center justify-center gap-2">
          <AppButton
            :href="appSource.githubReleasesUrl"
            target="_blank"
            rel="noopener noreferrer"
            color="primary"
            variant="solid"
            size="sm"
            icon="i-ri-github-fill"
            trailing-icon="i-lucide-arrow-up-right"
            label="前往 GitHub Releases 查看"
          />
          <AppButton
            v-if="hasNativeDownloads"
            :to="`${detailPath}#downloads`"
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-download"
            label="下载客户端"
          />
        </div>
      </section>
    </div>
  </AppContainer>
</template>
