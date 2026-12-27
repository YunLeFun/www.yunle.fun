<script setup lang="ts">
import type { Component } from 'vue'
import type { AppLandingConfig, AppLandingShowcaseId } from '~/config/app-landings'
import type { AppDetailMeta } from '~/utils/app-detail'
import CookShowcase from '~/components/apps/showcases/CookShowcase.vue'
import LifeShowcase from '~/components/apps/showcases/LifeShowcase.vue'
import SaierShowcase from '~/components/apps/showcases/SaierShowcase.vue'
import TodoShowcase from '~/components/apps/showcases/TodoShowcase.vue'
import YunBoxShowcase from '~/components/apps/showcases/YunBoxShowcase.vue'

const props = defineProps<{
  landing: AppLandingConfig
  meta: AppDetailMeta
  appName: string
}>()

const showcaseRegistry: Record<AppLandingShowcaseId, Component> = {
  'todo-multiplatform': TodoShowcase,
  'saier-studio': SaierShowcase,
  'cook-kitchen': CookShowcase,
  'life-moments': LifeShowcase,
  'yunbox-workflow': YunBoxShowcase,
}

const activeShowcase = computed(() =>
  props.landing.customShowcase ? showcaseRegistry[props.landing.customShowcase] : undefined,
)
</script>

<template>
  <div class="space-y-10">
    <!-- 个性化定制预览区（由注册表按应用分发） -->
    <component
      :is="activeShowcase"
      v-if="activeShowcase"
      :landing="landing"
      :meta="meta"
      :app-name="appName"
    />

    <!-- 核心特性网格 -->
    <section v-if="landing.highlights.length" aria-labelledby="highlights-title" class="space-y-4">
      <h2 id="highlights-title" class="app-detail-label mb-0!">
        核心特性
      </h2>
      <div class="grid gap-3.5 sm:grid-cols-2">
        <div
          v-for="item in landing.highlights"
          :key="item.title"
          class="highlight-card relative overflow-hidden rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg-elevated)]/45 p-4"
        >
          <span class="highlight-card__hairline" aria-hidden="true" />
          <div class="flex items-center gap-2.5">
            <span class="highlight-card__icon flex size-7 shrink-0 items-center justify-center rounded-[var(--ylf-radius-xs)]">
              <Icon :name="item.icon" class="size-4" aria-hidden="true" />
            </span>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ item.title }}
            </h3>
          </div>
          <p class="mt-2 text-xs leading-relaxed text-muted">
            {{ item.description }}
          </p>
        </div>
      </div>
    </section>

    <!-- 权益对照（按应用可选配置） -->
    <section v-if="landing.entitlements?.rows.length" aria-labelledby="entitlements-title" class="space-y-4">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <div class="space-y-1">
          <h2 id="entitlements-title" class="app-detail-label mb-0!">
            {{ landing.entitlements.title || '免费与会员权益' }}
          </h2>
          <p class="text-xs leading-relaxed text-muted">
            {{ landing.entitlements.summary }}
          </p>
        </div>
        <NuxtLink
          v-if="landing.entitlements.pricingUrl"
          :to="landing.entitlements.pricingUrl"
          class="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          <span>{{ landing.entitlements.pricingLabel || '了解云乐坊会员' }}</span>
          <Icon name="i-lucide-arrow-right" class="size-3.5" aria-hidden="true" />
        </NuxtLink>
      </div>

      <div class="overflow-x-auto rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg-elevated)]/35">
        <table class="w-full min-w-[540px] border-collapse text-left text-xs">
          <thead>
            <tr class="border-b border-[var(--ui-border-muted)] bg-[var(--ui-bg-elevated)]/65 text-[11px] font-semibold text-highlighted">
              <th class="px-3.5 py-2.5">
                权益维度
              </th>
              <th class="px-3.5 py-2.5">
                免费基础版
              </th>
              <th class="px-3.5 py-2.5 text-primary">
                云乐坊会员
              </th>
              <th v-if="landing.entitlements.rows.some(r => Boolean(r.selfHosted))" class="px-3.5 py-2.5">
                开源自建
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--ui-border-muted)]">
            <tr v-for="row in landing.entitlements.rows" :key="row.feature">
              <td class="px-3.5 py-2.5 font-medium text-highlighted">
                {{ row.feature }}
              </td>
              <td class="px-3.5 py-2.5 leading-relaxed text-muted">
                {{ row.free }}
              </td>
              <td class="px-3.5 py-2.5 font-medium leading-relaxed text-highlighted">
                {{ row.member }}
              </td>
              <td v-if="landing.entitlements.rows.some(r => Boolean(r.selfHosted))" class="px-3.5 py-2.5 leading-relaxed text-muted">
                {{ row.selfHosted || '—' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <p v-if="landing.entitlements.footnote" class="text-[11px] leading-relaxed text-dimmed">
        {{ landing.entitlements.footnote }}
      </p>
    </section>

    <!-- 用户向使用说明与文档导流 -->
    <section v-if="landing.guides.length || meta.docsUrl" aria-labelledby="guides-title" class="space-y-4">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="guides-title" class="app-detail-label mb-0!">
          使用说明
        </h2>
        <a
          v-if="meta.docsUrl"
          :href="meta.docsUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          <span>{{ landing.docsLinkLabel || '查看开发者与自建文档' }}</span>
          <Icon name="i-lucide-arrow-up-right" class="size-3.5" aria-hidden="true" />
        </a>
      </div>

      <div class="divide-y divide-[var(--ui-border-muted)] rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)]">
        <details
          v-for="(guide, idx) in landing.guides"
          :key="guide.title"
          :open="idx === 0"
          class="group p-4 transition-colors hover:bg-[var(--ylf-surface-hover)]/40"
        >
          <summary class="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-highlighted">
            <span class="flex items-center gap-2.5">
              <span class="rounded bg-[var(--ui-bg-muted)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-dimmed">
                {{ String(idx + 1).padStart(2, '0') }}
              </span>
              <span>{{ guide.title }}</span>
            </span>
            <Icon
              name="i-lucide-chevron-down"
              class="size-4 shrink-0 text-muted transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <p class="mt-2.5 pl-8 text-xs leading-relaxed text-muted">
            {{ guide.summary }}
          </p>
          <ol v-if="guide.steps?.length" class="mt-2 list-decimal space-y-1 pl-12 text-xs leading-relaxed text-muted">
            <li v-for="step in guide.steps" :key="step">
              {{ step }}
            </li>
          </ol>
        </details>
      </div>
    </section>
  </div>
</template>

<style scoped>
.highlight-card {
  transition:
    transform var(--ylf-duration-fast) var(--ylf-ease-standard),
    border-color var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.highlight-card__hairline {
  position: absolute;
  inset: 0 18% auto;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    color-mix(in srgb, var(--app-accent, var(--ui-primary)) 45%, transparent),
    transparent
  );
  opacity: 0.7;
  pointer-events: none;
}

.highlight-card__icon {
  background: color-mix(in srgb, var(--app-accent, var(--ui-primary)) 12%, transparent);
  color: var(--app-accent, var(--ui-primary));
}

@media (hover: hover) and (pointer: fine) {
  .highlight-card:hover {
    transform: translateY(-2px);
    border-color: color-mix(in srgb, var(--app-accent, var(--ui-primary)) 28%, var(--ui-border));
  }
}

@media (prefers-reduced-motion: reduce) {
  .highlight-card,
  .group summary svg {
    transition: none;
  }

  .highlight-card:hover {
    transform: none;
  }
}
</style>
