<script setup lang="ts">
import { appIcons } from '~/config/app-icons'
import { homePage } from '~/config/home'
</script>

<template>
  <AppContainer>
    <section class="quick-apps pt-5 sm:pt-9" aria-labelledby="quick-apps-title">
      <header class="mb-1 flex items-center justify-between gap-2 sm:mb-5">
        <h2 id="quick-apps-title" class="text-xl font-semibold sm:text-[1.625rem]">
          今天想做点什么？
        </h2>
        <NuxtLink
          :to="homePage.hero.action.to"
          data-cloud-link
          class="inline-flex min-h-11 shrink-0 items-center gap-1 text-[0.8125rem] font-medium underline-offset-4 hover:underline sm:gap-2 sm:text-sm"
        >
          全部应用
          <Icon name="i-lucide-arrow-up-right" class="size-4" aria-hidden="true" />
        </NuxtLink>
      </header>
      <ul class="grid grid-cols-1 gap-x-4 sm:grid-cols-2 lg:grid-cols-4">
        <li v-for="app in homePage.quickApps" :key="app.appId">
          <a
            :href="app.href"
            target="_blank"
            rel="noopener noreferrer"
            class="group relative flex min-h-20 items-center gap-3.5 py-4 outline-offset-2 sm:gap-4 sm:py-5"
          >
            <img
              :src="appIcons[app.appId]"
              alt=""
              width="52"
              height="52"
              class="size-[46px] shrink-0 rounded-[12px] sm:size-[52px]"
              decoding="async"
            >
            <span class="min-w-0">
              <span class="block text-base font-semibold underline-offset-4 group-hover:underline sm:text-[1.0625rem]">{{ app.name }}</span>
              <span class="mt-0.5 block text-[0.8125rem] text-[var(--ylf-c-text-2)] sm:mt-1 sm:text-sm">{{ app.task }}</span>
              <span class="sr-only">，在新标签页打开</span>
            </span>
            <Icon name="i-lucide-arrow-up-right" class="ml-auto size-4 shrink-0 opacity-75 lg:absolute lg:top-5 lg:right-0 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-visible:opacity-100" aria-hidden="true" />
          </a>
        </li>
      </ul>
    </section>
  </AppContainer>
</template>

<style scoped>
.quick-apps {
  color: color-mix(in srgb, var(--ylf-c-text) 88%, var(--cloud-rail));
}

.quick-apps header a,
.quick-apps li :deep(svg) {
  color: color-mix(in srgb, var(--ylf-c-brand) 60%, var(--ylf-c-text));
}

.quick-apps li {
  border-top: 1px solid color-mix(in srgb, var(--cloud-rail) 26%, transparent);
}
</style>
