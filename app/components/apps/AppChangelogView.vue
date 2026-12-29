<script setup lang="ts">
import type { ClientReleaseManifest } from '#shared/utils/client-release-manifest'
import { resolveCanonicalProductSlug } from '#shared/config/products'
import { getAppChangelogSource } from '#shared/utils/app-changelog'
import { isValidReleasePrefix } from '#shared/utils/client-release-manifest'
import { useAppChangelog } from '~/composables/useAppChangelog'
import { useAppChangelogHistory } from '~/composables/useAppChangelogHistory'
import { getAppLandingConfig, resolveLandingClientOverrides } from '~/config/app-landings'
import { formatAppDateTime } from '~/utils/app-date'
import { resolveAppDetailMeta } from '~/utils/app-detail'
import { getOfficialEntryPath } from '~/utils/appRoutes'
import AppChangelogTimeline from './AppChangelogTimeline.vue'

const slug = resolveCanonicalProductSlug(String(useRoute().params.slug ?? ''))
const landing = getAppLandingConfig(slug)
if (!slug || !landing)
  throw createError({ statusCode: 404, message: '未找到该应用' })

const source = getAppChangelogSource(slug)
const detailPath = getOfficialEntryPath(slug)
const name = landing.fallbackRecord.name
const title = `${name} 更新日志`
const description = source
  ? `同步自 ${source.githubRepo}`
  : `${name} 暂未公开更新日志。`

useSeoMeta({ title, ogTitle: `${title} - 云乐坊`, description, ogDescription: description })

// Download discovery must not block the cached release timeline.
const { getAppBySlug } = useApps()
const overrides = resolveLandingClientOverrides(slug, useRuntimeConfig().public as Record<string, unknown>)
const { data: hasNativeDownloads } = useAsyncData(`app-changelog-downloads:${slug}`, async () => {
  const app = await getAppBySlug(slug).catch(() => null) ?? landing.fallbackRecord
  const prefix = app.isOfficial === true && isValidReleasePrefix(app.clients?.releasePrefix)
    ? app.clients?.releasePrefix
    : null
  const release = prefix
    ? await $fetch<{ manifest: ClientReleaseManifest }>(`/api/apps-platform/releases/${encodeURIComponent(prefix)}`, {
        timeout: 4000,
        retry: 0,
      }).catch(() => null)
    : null
  return resolveAppDetailMeta(app, {
    clientOverrides: overrides,
    releaseManifest: release?.manifest,
  }).clients.hasNativeClients
}, {
  server: false,
  default: () => resolveAppDetailMeta(landing.fallbackRecord, { clientOverrides: overrides }).clients.hasNativeClients,
})

const changelog = source ? await useAppChangelog(source) : null
const data = computed(() => changelog?.data.value)
const { entries, nextPage, loading, loadError, loadOlder } = useAppChangelogHistory(data)
const isDegraded = computed(() => Boolean(changelog?.error.value || data.value?.degraded))
const lastSync = computed(() => data.value?.stale && data.value.fetchedAt
  ? formatAppDateTime(Date.parse(data.value.fetchedAt))
  : null)
</script>

<template>
  <AppContainer class="py-8 sm:py-10" :style="{ '--app-accent': landing.accent }">
    <div class="mx-auto flex max-w-4xl flex-col gap-6 sm:gap-8">
      <SubpageHero
        :title="title"
        :description="source ? description : undefined"
        :back="detailPath"
        :back-label="`返回 ${name}`"
      >
        <template #trailing>
          <AppButton
            v-if="source"
            :href="source.githubReleasesUrl"
            target="_blank"
            rel="noopener noreferrer"
            color="neutral"
            variant="ghost"
            size="sm"
            aria-label="GitHub Releases"
            title="GitHub Releases"
            class="ylf-glass-btn shrink-0 max-sm:size-10 max-sm:px-0"
          >
            <Icon name="i-ri-github-fill" class="size-4" aria-hidden="true" />
            <span class="hidden sm:inline">GitHub Releases</span>
            <Icon name="i-lucide-arrow-up-right" class="hidden size-3.5 sm:inline" aria-hidden="true" />
          </AppButton>
        </template>
      </SubpageHero>

      <AppChangelogTimeline
        v-if="data && (entries.length || nextPage)"
        :entries="entries"
        :has-more="Boolean(nextPage)"
        :loading="loading"
        :load-error="loadError"
        :show-latest="!data.stale && !isDegraded"
        @more="loadOlder"
      >
        <template #actions>
          <AppButton
            v-if="hasNativeDownloads"
            :to="`${detailPath}#downloads`"
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-download"
            label="下载客户端"
          />
        </template>
        <template #status>
          <p v-if="lastSync" role="status" class="flex items-center gap-1.5 text-sm text-muted">
            <Icon name="i-lucide-history" class="size-4 shrink-0" aria-hidden="true" />
            <span>正在显示上次同步的记录 · <time :datetime="data.fetchedAt ?? undefined">{{ lastSync }}</time></span>
          </p>
          <p v-else-if="isDegraded" role="status" class="text-sm text-muted">
            暂时无法同步已发布版本，先显示待发布说明。
          </p>
        </template>
      </AppChangelogTimeline>

      <p v-else-if="data?.pending" role="status" class="flex items-center justify-center gap-2 py-12 text-sm text-muted">
        <Icon name="i-lucide-loader-circle" class="size-4 motion-safe:animate-spin" aria-hidden="true" />
        正在同步更新日志…
      </p>

      <section
        v-else
        class="flex flex-col items-center gap-4 rounded-[var(--ylf-radius-lg)] border border-default bg-[var(--ylf-surface)] px-6 py-12 text-center"
      >
        <Icon :name="isDegraded ? 'i-lucide-cloud-off' : 'i-lucide-scroll-text'" class="size-8 text-muted" aria-hidden="true" />
        <div class="space-y-1">
          <h2 class="text-base font-semibold text-highlighted">
            {{ isDegraded ? '暂时无法同步更新日志' : '暂无公开更新日志' }}
          </h2>
          <p class="text-sm text-muted">
            {{ isDegraded ? '请稍后再试，或前往 GitHub Releases 查看发布记录。' : `可以先到应用详情页了解${name}的功能和使用方式。` }}
          </p>
        </div>
        <div class="flex flex-wrap items-center justify-center gap-2">
          <AppButton :to="detailPath" :label="`返回${name}`" size="sm" icon="i-lucide-arrow-left" />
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
