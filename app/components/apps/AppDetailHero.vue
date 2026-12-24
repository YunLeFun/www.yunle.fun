<script setup lang="ts">
import type { AppSupport } from '~/composables/useAppTips'
import type { AppRecord } from '~/types/app'
import type { AppDetailMeta } from '~/utils/app-detail'
import { getAppChangelogSource } from '#shared/utils/app-changelog'
import { buildAppHeroEyebrow, formatAppDate, formatDisplayUrl } from '~/utils/app-detail'
import { getAppChangelogPath } from '~/utils/appRoutes'

const props = withDefaults(defineProps<{
  app: AppRecord
  summary?: string
  meta: AppDetailMeta
  isOwner: boolean
  showSupport?: boolean
}>(), {
  showSupport: true,
})

const emit = defineEmits<{
  supportChange: [support: AppSupport | null]
  loadingChange: [loading: boolean]
}>()

const toast = useAppToast()
const heroRef = shallowRef<HTMLElement | null>(null)
const spotlightActive = shallowRef(false)
let spotlightFrame = 0
let latestPointer = { x: 0, y: 0 }

const iconIndex = shallowRef(0)
const currentIconSrc = computed(() => props.meta.iconCandidates[iconIndex.value])
const eyebrowText = computed(() => buildAppHeroEyebrow(props.meta).join(' · '))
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

function applySpotlight() {
  spotlightFrame = 0
  const el = heroRef.value
  if (!el)
    return
  el.style.setProperty('--mx', `${latestPointer.x}px`)
  el.style.setProperty('--my', `${latestPointer.y}px`)
}

function handlePointerMove(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || !heroRef.value)
    return
  const box = heroRef.value.getBoundingClientRect()
  latestPointer = {
    x: event.clientX - box.left,
    y: event.clientY - box.top,
  }
  spotlightActive.value = true
  if (!spotlightFrame)
    spotlightFrame = requestAnimationFrame(applySpotlight)
}

function handlePointerLeave() {
  spotlightActive.value = false
  if (spotlightFrame) {
    cancelAnimationFrame(spotlightFrame)
    spotlightFrame = 0
  }
}

const { copiedKey, copy: copyToClipboard } = useCopyFeedback<'share'>()
const copiedShare = computed(() => copiedKey.value === 'share')

onBeforeUnmount(() => {
  if (spotlightFrame)
    cancelAnimationFrame(spotlightFrame)
})

async function copyShareUrl() {
  if (!import.meta.client)
    return
  const ok = await copyToClipboard(window.location.href, 'share')
  if (ok) {
    toast.add({
      title: '已复制应用链接',
      description: '快去分享给朋友吧',
      icon: 'i-lucide-check',
      color: 'success',
    })
  }
  else {
    toast.add({
      title: '复制失败',
      description: '请直接复制浏览器地址栏链接',
      color: 'warning',
    })
  }
}

const { recordLaunch } = useCloudHome()
function handleLaunchClick() {
  void recordLaunch(props.app._id)
  trackCloudAchievement({ kind: 'explore', appId: props.app._id })
}
</script>

<template>
  <section
    ref="heroRef"
    class="app-detail-hero"
    :class="{ 'is-spotlight-active': spotlightActive }"
    :style="{ '--app-accent': meta.accent }"
    @pointermove="handlePointerMove"
    @pointerleave="handlePointerLeave"
  >
    <span class="app-detail-hero__spotlight" aria-hidden="true" />

    <div class="app-detail-hero__icon" style="--i: 0">
      <img
        v-if="currentIconSrc"
        :src="currentIconSrc"
        :alt="app.name"
        class="app-detail-hero__icon-img"
        width="88"
        height="88"
        fetchpriority="high"
        decoding="async"
        @error="handleIconError"
      >
      <span v-else-if="app.emoji" class="app-detail-hero__icon-emoji" aria-hidden="true">{{ app.emoji }}</span>
      <Icon v-else name="i-lucide-cloud" class="app-detail-hero__icon-fallback" aria-hidden="true" />
    </div>

    <div class="app-detail-hero__eyebrow" style="--i: 1">
      <span>{{ eyebrowText }}</span>
      <AppBadge
        v-if="!meta.isPublicListing"
        :label="meta.visibilityLabel"
        :color="meta.visibilityTone"
        variant="soft"
        size="xs"
      />
    </div>

    <h1 class="app-detail-hero__title" style="--i: 2">
      {{ app.name }}
    </h1>

    <p class="app-detail-hero__description" style="--i: 3">
      {{ summary || app.description || '一朵等待你亲自探索的云端应用。' }}
    </p>

    <div class="app-detail-hero__actions" style="--i: 4">
      <AppButton
        v-if="meta.primaryUrl"
        :href="meta.primaryUrl"
        target="_blank"
        rel="noopener noreferrer"
        size="lg"
        label="打开应用"
        trailing-icon="i-lucide-arrow-up-right"
        class="app-detail-hero__cta w-full sm:w-auto"
        @click="handleLaunchClick"
      />
      <AppButton
        v-else-if="meta.clients.hasNativeClients"
        href="#downloads"
        size="lg"
        icon="i-lucide-download"
        label="下载客户端"
        class="app-detail-hero__cta w-full sm:w-auto"
      />

      <div class="app-detail-hero__secondary">
        <AppButton
          v-if="meta.primaryUrl && meta.clients.hasNativeClients"
          href="#downloads"
          color="neutral"
          variant="ghost"
          size="lg"
          icon="i-lucide-download"
          label="下载客户端"
        />

        <AppButton
          v-if="meta.landing && getAppChangelogSource(meta.landing.slug)"
          :to="getAppChangelogPath(meta.landing.slug)"
          color="neutral"
          variant="ghost"
          size="lg"
          icon="i-lucide-scroll-text"
          label="更新日志"
        />

        <AppButton
          v-if="meta.githubUrl"
          :href="meta.githubUrl"
          target="_blank"
          rel="noopener noreferrer"
          color="neutral"
          variant="ghost"
          size="lg"
          icon="i-ri-github-fill"
          label="GitHub"
        />

        <AppTipButton
          v-if="showSupport"
          :app="app"
          variant="ghost"
          size="lg"
          hide-stats
          show-count
          @support-change="emit('supportChange', $event)"
          @loading-change="emit('loadingChange', $event)"
        />

        <AppButton
          color="neutral"
          variant="ghost"
          size="icon-lg"
          :icon="copiedShare ? 'i-lucide-check' : 'i-lucide-share-2'"
          :aria-label="copiedShare ? '已复制应用链接' : '分享应用链接'"
          title="分享应用链接"
          @click="copyShareUrl"
        />
      </div>
    </div>

    <div class="app-detail-hero__meta" style="--i: 5">
      <span v-if="primaryDomain" class="font-mono">{{ primaryDomain }}</span>
      <span v-if="primaryDomain" aria-hidden="true">·</span>
      <NuxtLink :to="`/u/${encodeURIComponent(app.ownerLogin)}`" class="hover:text-highlighted transition-colors">
        @{{ app.ownerLogin }}
      </NuxtLink>
      <span aria-hidden="true">·</span>
      <span class="tabular-nums">更新于 {{ formatAppDate(app.updatedAt) }}</span>
    </div>
  </section>
</template>

<style scoped>
.app-detail-hero {
  position: relative;
  isolation: isolate;
  padding-block: 2.5rem 2.75rem;
}

@media (min-width: 640px) {
  .app-detail-hero {
    padding-block: 4.25rem 3.5rem;
  }
}

/* Single Accent Aura bleeding softly behind the product stage */
.app-detail-hero::before {
  position: absolute;
  z-index: -2;
  inset: -4.5rem auto auto -6rem;
  width: min(40rem, calc(100% + 6rem));
  height: 24rem;
  background: radial-gradient(closest-side, color-mix(in srgb, var(--app-accent) 22%, transparent), transparent);
  filter: blur(52px);
  opacity: 0.45;
  pointer-events: none;
  content: '';
  animation: hero-aura-in 700ms var(--ylf-ease-standard) backwards;
}

.dark .app-detail-hero::before {
  opacity: 0.85;
}

.app-detail-hero__spotlight {
  display: none;
}

@media (hover: hover) and (pointer: fine) {
  .dark .app-detail-hero__spotlight {
    display: block;
    position: absolute;
    z-index: -1;
    inset: -2rem -1rem;
    border-radius: var(--ylf-radius-xl);
    background: radial-gradient(
      320px circle at var(--mx, 50%) var(--my, 35%),
      rgb(255 255 255 / 4.5%),
      transparent 72%
    );
    opacity: 0;
    pointer-events: none;
    transition: opacity 260ms var(--ylf-ease-standard);
  }

  .dark .app-detail-hero.is-spotlight-active .app-detail-hero__spotlight {
    opacity: 1;
  }
}

@media (hover: hover) and (pointer: fine) and (min-width: 1024px) {
  .dark .app-detail-hero__spotlight {
    inset: -2rem;
  }
}

.app-detail-hero__icon {
  display: grid;
  width: 4.5rem;
  height: 4.5rem;
  place-items: center;
  overflow: hidden;
  border-radius: 22.37%;
  background: var(--ui-bg-elevated);
  box-shadow:
    inset 0 0 0 1px rgb(0 0 0 / 6%),
    0 18px 40px -18px color-mix(in srgb, var(--app-accent) 52%, transparent);
  animation: hero-icon-in 620ms var(--ylf-ease-standard) backwards;
}

.dark .app-detail-hero__icon {
  box-shadow:
    inset 0 0 0 1px rgb(255 255 255 / 9%),
    0 18px 40px -18px color-mix(in srgb, var(--app-accent) 56%, transparent);
}

@media (min-width: 640px) {
  .app-detail-hero__icon {
    width: 5.5rem;
    height: 5.5rem;
  }
}

.app-detail-hero__icon-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.app-detail-hero__icon-emoji {
  font-size: 2.35rem;
  line-height: 1;
}

@media (min-width: 640px) {
  .app-detail-hero__icon-emoji {
    font-size: 2.75rem;
  }
}

.app-detail-hero__icon-fallback {
  width: 2.25rem;
  height: 2.25rem;
  color: var(--app-accent);
}

.app-detail-hero__eyebrow {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-top: 1.5rem;
  color: var(--ui-text-dimmed);
  font-size: 0.75rem;
  font-weight: 500;
  letter-spacing: 0.04em;
  animation: hero-item-in 520ms var(--ylf-ease-standard) calc(var(--i, 1) * 60ms) backwards;
}

.app-detail-hero__title {
  margin-top: 0.55rem;
  color: var(--ui-text-highlighted);
  font-family: var(--ylf-font-heading);
  font-size: var(--ylf-type-display);
  font-weight: 600;
  letter-spacing: -0.035em;
  line-height: 1.08;
  text-wrap: balance;
  animation: hero-item-in 520ms var(--ylf-ease-standard) calc(var(--i, 2) * 60ms) backwards;
}

.app-detail-hero__description {
  margin-top: 0.95rem;
  max-width: 48ch;
  color: var(--ui-text-muted);
  font-size: 1.0625rem;
  line-height: 1.65;
  animation: hero-item-in 520ms var(--ylf-ease-standard) calc(var(--i, 3) * 60ms) backwards;
}

.app-detail-hero__actions {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 0.65rem;
  margin-top: 1.75rem;
  animation: hero-item-in 520ms var(--ylf-ease-standard) calc(var(--i, 4) * 60ms) backwards;
}

@media (min-width: 640px) {
  .app-detail-hero__actions {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
}

.app-detail-hero__secondary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
}

.app-detail-hero__cta {
  transition:
    box-shadow var(--ylf-duration-fast) var(--ylf-ease-standard),
    background-color var(--ylf-duration-fast) var(--ylf-ease-standard),
    transform var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.app-detail-hero__cta :deep([data-icon='inline-end']) {
  transition: translate var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.app-detail-hero__cta:hover {
  box-shadow:
    0 0 0 1px color-mix(in srgb, var(--app-accent) 32%, transparent),
    0 10px 30px -10px color-mix(in srgb, var(--app-accent) 48%, transparent);
}

.app-detail-hero__cta:hover :deep([data-icon='inline-end']) {
  translate: 2px -2px;
}

/* Crisp high-contrast primary action on Graphite Ink dark canvas */
.dark .app-detail-hero__cta[data-slot='button'] {
  background: #ededed;
  color: #0a0a0a;
  border-color: transparent;
}

.dark .app-detail-hero__cta[data-slot='button']:hover:not(:disabled, [aria-disabled='true']) {
  background: #ffffff;
}

.app-detail-hero__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
  margin-top: 1.5rem;
  color: var(--ui-text-dimmed);
  font-size: 0.8125rem;
  overflow-wrap: anywhere;
  animation: hero-item-in 520ms var(--ylf-ease-standard) calc(var(--i, 5) * 60ms) backwards;
}

@keyframes hero-aura-in {
  from {
    opacity: 0;
  }
}

@keyframes hero-icon-in {
  from {
    opacity: 0;
    scale: 0.96;
    filter: blur(8px);
  }
}

@keyframes hero-item-in {
  from {
    opacity: 0;
    translate: 0 8px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .app-detail-hero::before,
  .app-detail-hero__icon,
  .app-detail-hero__eyebrow,
  .app-detail-hero__title,
  .app-detail-hero__description,
  .app-detail-hero__actions,
  .app-detail-hero__meta {
    animation: none;
  }

  .app-detail-hero__spotlight,
  .app-detail-hero__cta,
  .app-detail-hero__cta :deep([data-icon='inline-end']) {
    transition: none;
  }

  .app-detail-hero__cta:hover :deep([data-icon='inline-end']) {
    translate: none;
  }
}
</style>
