<script setup lang="ts">
import type { AppSupport } from '~/composables/useAppTips'
import type { AppRecord } from '~/types/app'
import type { AppDetailMeta } from '~/utils/app-detail'
import { getAppChangelogSource } from '#shared/utils/app-changelog'
import { getAppChangelogPath } from '~/utils/appRoutes'

defineProps<{
  app: AppRecord
  meta: AppDetailMeta
  showSupport: boolean
}>()

const emit = defineEmits<{
  supportChange: [support: AppSupport | null]
  loadingChange: [loading: boolean]
}>()

const toast = useAppToast()
const { copiedKey, copy: copyToClipboard } = useCopyFeedback<'share'>()
const copiedShare = computed(() => copiedKey.value === 'share')

async function copyShareUrl(select: () => void) {
  select()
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
</script>

<template>
  <AppDisclosure label="更多操作" :align="meta.primaryUrl || meta.clients.hasNativeClients ? 'end' : 'start'" icon-only>
    <template #trigger>
      <Icon name="i-lucide-ellipsis" class="size-6" aria-hidden="true" />
    </template>

    <template #default="{ select }">
      <div role="group" aria-label="应用操作" class="app-detail-more">
        <AppButton
          color="neutral"
          variant="ghost"
          size="lg"
          :icon="copiedShare ? 'i-lucide-check' : 'i-lucide-share-2'"
          :label="copiedShare ? '已复制链接' : '分享链接'"
          @click="copyShareUrl(select)"
        />
        <AppButton
          v-if="meta.landing && getAppChangelogSource(meta.landing.slug)"
          :to="getAppChangelogPath(meta.landing.slug)"
          color="neutral"
          variant="ghost"
          size="lg"
          icon="i-lucide-scroll-text"
          label="更新日志"
          @click="select"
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
          @click="select"
        />
        <!-- 原生 details 收起时保留组件，侧栏也依赖这里加载的支持统计。 -->
        <AppTipButton
          v-if="showSupport"
          :app="app"
          variant="ghost"
          size="lg"
          hide-stats
          show-count
          @activate="select"
          @support-change="emit('supportChange', $event)"
          @loading-change="emit('loadingChange', $event)"
        />
      </div>
    </template>
  </AppDisclosure>
</template>

<style scoped>
.app-detail-more {
  min-width: 9rem;
}

.app-detail-more :deep([data-slot='button']) {
  width: 100%;
  justify-content: flex-start;
  gap: 0.75rem;
  padding-inline: 1rem;
  border-radius: 0.625rem;
}
</style>
