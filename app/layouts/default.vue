<script setup lang="ts">
import { getCloudJourneyPath } from '~/utils/cloud-journey'

const route = useRoute()
const journeyPath = computed(() => getCloudJourneyPath(route.path))
const hasSky = computed(() => journeyPath.value !== null)
const isHome = computed(() => journeyPath.value === '/')
const showSky = shallowRef(hasSky.value)
// Keep the same sky stage and animation clock once a journey has started.
watch(hasSky, (visible) => {
  if (visible)
    showSky.value = true
})
</script>

<template>
  <div class="bg-background">
    <a
      href="#main-content"
      class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-foreground focus:ring-2 focus:ring-ring"
    >
      跳至主要内容
    </a>

    <!-- 导航和正文共用外层底色，避免移动端合成玻璃时透出未模糊的文字。 -->
    <AppHeader :transparent-top="isHome" />
    <LazySiteAnnouncement :hydrate-after="5000" />

    <main
      id="main-content"
      :class="{ 'site-main--sky': hasSky, 'site-main--home-bleed': isHome, 'site-main--apps': journeyPath === '/apps' }"
      tabindex="-1"
    >
      <!-- 天空不接收指针事件，首屏可见时就接管服务端节点，避免首次切页时重建。 -->
      <LazyCloudsCloudJourneySky v-if="showSky" :journey="journeyPath" hydrate-on-visible />
      <div class="site-main__content">
        <slot />
      </div>
    </main>

    <LazyAppFooter hydrate-on-visible />
  </div>
</template>

<style scoped>
.site-main--sky {
  position: relative;
  isolation: isolate;
}
.site-main--sky > .site-main__content {
  position: relative;
  z-index: 1;
}

/* 应用页的天空与搜索区叠在首行，行高由内容撑开，目录始终在下一行。 */
.site-main--apps {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  overflow-x: clip;
}

.site-main--apps > .site-main__content {
  display: contents;
}
</style>
