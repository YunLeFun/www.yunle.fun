<script setup lang="ts">
import type { AppSupport } from '~/composables/useAppTips'
import type { AppRecord } from '~/types/app'
import type { AppDetailMeta } from '~/utils/app-detail'
import { NuxtLink } from '#components'
import { isFallbackAppRecord } from '~/config/app-landings'
import { buildAppHeroEyebrow, formatAppDate, formatDisplayUrl } from '~/utils/app-detail'
import AppDetailMore from './AppDetailMore.vue'

const props = withDefaults(defineProps<{
  app: AppRecord
  summary?: string
  meta: AppDetailMeta
  showSupport?: boolean
}>(), {
  showSupport: true,
})

const emit = defineEmits<{
  supportChange: [support: AppSupport | null]
  loadingChange: [loading: boolean]
}>()

const iconIndex = shallowRef(0)
const currentIconSrc = computed(() => props.meta.iconCandidates[iconIndex.value])
const eyebrowText = computed(() => buildAppHeroEyebrow(props.meta).join(' · '))
const latest = computed(() => props.meta.releases[0])
const releaseLink = computed(() => props.meta.changelogPath || props.meta.clients.githubReleasesUrl)
const platformNames = { macos: 'macOS', windows: 'Windows', android: 'Android', linux: 'Linux' }
const primaryDomain = computed(() => props.meta.primaryUrl ? formatDisplayUrl(props.meta.primaryUrl) : null)

watch(
  [() => props.app._id, () => props.meta.iconCandidates],
  () => {
    iconIndex.value = 0
  },
)

function handleIconError() {
  if (iconIndex.value < props.meta.iconCandidates.length)
    iconIndex.value += 1
}

const launchLabel = computed(() => {
  if (props.meta.landing?.primaryActionLabel)
    return props.meta.landing.primaryActionLabel
  const name = props.app.name.trim()
  return name && Array.from(name).length <= 4 ? `打开${name}` : '打开应用'
})

const { recordLaunch } = useCloudHome()
function handleLaunchClick() {
  if (isFallbackAppRecord(props.app))
    return
  void recordLaunch(props.app._id)
  trackCloudAchievement({ kind: 'explore', appId: props.app._id })
}
</script>

<template>
  <section class="app-detail-hero">
    <div class="app-detail-hero__identity">
      <div class="app-detail-hero__icon" aria-hidden="true">
        <img
          v-if="currentIconSrc"
          :src="currentIconSrc"
          alt=""
          class="size-full object-cover"
          width="88"
          height="88"
          fetchpriority="high"
          decoding="async"
          @error="handleIconError"
        >
        <span v-else-if="app.emoji" class="text-4xl sm:text-[2.75rem]">{{ app.emoji }}</span>
        <Icon v-else name="i-lucide-cloud" class="size-9 text-[var(--app-accent)]" />
      </div>
      <div class="min-w-0">
        <h1 class="app-detail-hero__title">
          {{ app.name }}
        </h1>
        <div class="mt-1.5 flex flex-wrap items-center gap-2 text-[0.8125rem] font-medium text-muted">
          <span>{{ eyebrowText }}</span>
          <AppBadge
            v-if="!meta.isPublicListing"
            :label="meta.visibilityLabel"
            :color="meta.visibilityTone"
            variant="soft"
            size="xs"
          />
        </div>
      </div>
    </div>

    <p class="app-detail-hero__description">
      {{ summary || app.description || '一朵等待你亲自探索的云端应用。' }}
    </p>

    <div class="app-detail-hero__actions">
      <AppButton
        v-if="meta.primaryUrl"
        :href="meta.primaryUrl"
        target="_blank"
        rel="noopener noreferrer"
        size="lg"
        :label="launchLabel"
        trailing-icon="i-lucide-arrow-up-right"
        class="app-detail-hero__cta"
        @click="handleLaunchClick"
      />
      <AppButton
        v-if="meta.clients.hasNativeClients"
        href="#downloads"
        :color="meta.primaryUrl ? 'neutral' : 'primary'"
        :variant="meta.primaryUrl ? 'outline' : 'solid'"
        size="lg"
        icon="i-lucide-download"
        :class="meta.primaryUrl ? 'app-detail-hero__download' : 'app-detail-hero__cta'"
      >
        <span>下载<span :class="{ 'max-[360px]:sr-only': meta.primaryUrl }">客户端</span></span>
      </AppButton>
      <AppButton
        v-else-if="meta.docsUrl"
        :href="meta.docsUrl"
        target="_blank"
        rel="noopener noreferrer"
        color="neutral"
        variant="outline"
        size="lg"
        icon="i-lucide-book-open"
        label="查看文档"
        class="app-detail-hero__download"
      />
      <AppDetailMore
        :app="app"
        :meta="meta"
        :show-support="showSupport"
        @support-change="emit('supportChange', $event)"
        @loading-change="emit('loadingChange', $event)"
      />
    </div>

    <div class="app-detail-hero__meta">
      <component
        :is="releaseLink ? NuxtLink : 'span'"
        v-if="latest"
        :to="releaseLink || undefined"
        :target="releaseLink && !meta.changelogPath ? '_blank' : undefined"
        class="app-detail-hero__release group rounded-lg tabular-nums"
      >
        <AppBadge variant="soft" tone="blue">
          最新 {{ latest.platform ? `${platformNames[latest.platform]} ` : '' }}v{{ latest.version }}
        </AppBadge>
        <time :datetime="latest.publishedAt" :title="`北京时间 ${latest.dateLabel}`" class="whitespace-nowrap">
          <span :class="{ 'max-[420px]:sr-only': latest.platform }">发布于 </span><span class="max-[360px]:sr-only">{{ latest.dateLabel.slice(0, 5) }}</span>{{ latest.dateLabel.slice(5) }}
        </time>
        <span v-if="releaseLink" class="inline-flex items-center gap-0.5 font-medium whitespace-nowrap text-[var(--ylf-accent-blue-text)] underline-offset-4 group-hover:underline">
          {{ meta.changelogPath ? '更新日志' : 'GitHub Releases' }}
          <Icon :name="meta.changelogPath ? 'i-lucide-chevron-right' : 'i-lucide-arrow-up-right'" class="size-3.5 max-[360px]:hidden" aria-hidden="true" />
        </span>
      </component>
      <div class="app-detail-hero__byline">
        <template v-if="primaryDomain">
          <span class="hidden max-w-full font-mono break-all sm:inline">{{ primaryDomain }}</span>
          <span class="hidden sm:inline" aria-hidden="true">·</span>
        </template>
        <NuxtLink :to="`/u/${encodeURIComponent(app.ownerLogin)}`" class="break-all transition-colors hover:text-highlighted">
          @{{ app.ownerLogin }}
        </NuxtLink>
        <template v-if="!latest">
          <span aria-hidden="true">·</span>
          <span class="tabular-nums">更新于 {{ formatAppDate(app.updatedAt) }}</span>
        </template>
      </div>
    </div>
  </section>
</template>

<style scoped>
.app-detail-hero {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: center;
  gap: 1.5rem;
  padding-block: 2rem;
}

.app-detail-hero__identity {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.app-detail-hero__icon {
  position: relative;
  display: grid;
  width: clamp(4.5rem, 8vw, 5.5rem);
  aspect-ratio: 1;
  flex: none;
  place-items: center;
  overflow: hidden;
  border-radius: 22.37%;
  background: var(--ui-bg-elevated);
  box-shadow:
    0 1px 2px 0 rgb(15 23 42 / 6%),
    0 10px 24px -12px rgb(15 23 42 / 22%);
}

.app-detail-hero__icon::after {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  box-shadow:
    inset 0 0 0 1px rgb(15 23 42 / 8%),
    inset 0 1px 0 0 rgb(255 255 255 / 60%);
  content: '';
}

.dark .app-detail-hero__icon {
  box-shadow:
    0 1px 2px 0 rgb(0 0 0 / 35%),
    0 12px 26px -12px rgb(0 0 0 / 60%);
}

.dark .app-detail-hero__icon::after {
  box-shadow:
    inset 0 0 0 1px rgb(255 255 255 / 14%),
    inset 0 1px 0 0 rgb(255 255 255 / 18%);
}

.app-detail-hero__title {
  overflow-wrap: anywhere;
  font-family: var(--ylf-font-heading);
  font-size: clamp(1.875rem, 3.5vw, 2.5rem);
  font-weight: 600;
  line-height: 1.2;
  color: var(--ui-text-highlighted);
  text-wrap: balance;
}

.app-detail-hero__description {
  max-width: 42rem;
  color: var(--ui-text-muted);
  font-size: 1.0625rem;
  line-height: 1.75;
  overflow-wrap: anywhere;
  text-wrap: balance;
}

.app-detail-hero__actions,
.app-detail-hero__meta,
.app-detail-hero__byline,
.app-detail-hero__release {
  display: flex;
  align-items: center;
  gap: 0.625rem;
}

.app-detail-hero__actions {
  position: relative;
  z-index: 2;
}

.app-detail-hero__cta {
  font-weight: 600;
}

.app-detail-hero__meta,
.app-detail-hero__byline,
.app-detail-hero__release {
  flex-wrap: wrap;
  row-gap: 0.25rem;
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
}

.app-detail-hero__release {
  min-height: 2.75rem;
  margin-block-start: -0.375rem;
}

@media (max-width: 767px) {
  .app-detail-hero__release {
    width: 100%;
    column-gap: 0.5rem;
  }
}

@media (max-width: 639px) {
  .app-detail-hero__cta {
    min-width: 0;
    flex: 1;
    padding-inline: 0.5rem;
  }

  .app-detail-hero__download {
    padding-inline: 0.75rem;
  }
}

@media (max-width: 375px) {
  .app-detail-hero__release {
    column-gap: 0.375rem;
    font-size: 0.75rem;
  }
}

@media (min-width: 768px) {
  .app-detail-hero__release {
    margin-block-end: -0.375rem;
  }

  .app-detail-hero__release + .app-detail-hero__byline {
    margin-inline-start: 0.375rem;
    padding-inline-start: 1rem;
    border-inline-start: 1px solid var(--ui-border);
  }

  .app-detail-hero {
    grid-template-columns: minmax(0, 1fr) auto;
    padding-block: 2.75rem;
  }

  .app-detail-hero__actions:has(.app-detail-hero__cta) {
    grid-area: 1 / 2;
  }

  .app-detail-hero__description,
  .app-detail-hero__meta {
    grid-column: 1 / -1;
  }

  .app-detail-hero__identity {
    gap: 1.5rem;
  }
}
</style>
