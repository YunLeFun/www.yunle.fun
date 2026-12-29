<script setup lang="ts">
import YlfCuteCloud from '@yunlefun/vue/components/YlfCuteCloud.vue'
import { Card } from '@/components/ui/card'

const route = useRoute()
const boarding = computed(() => route.name === 'login' || route.name === 'signup' || route.name === 'link')
</script>

<template>
  <div class="ylf-auth-shell relative min-h-screen min-h-dvh overflow-x-hidden" :class="{ 'ylf-auth-boarding': boarding }">
    <div class="ylf-auth-clouds pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <YlfCuteCloud shape="long" class="ylf-auth-cloud ylf-auth-cloud--near" />
      <YlfCuteCloud shape="small" class="ylf-auth-cloud ylf-auth-cloud--far" />
    </div>
    <div class="absolute left-4 top-[calc(env(safe-area-inset-top)_+_0.75rem)] z-20 sm:left-8 sm:top-8">
      <AppButton
        icon="i-lucide-arrow-left"
        to="/"
        size="lg"
        color="neutral"
        variant="ghost"
        class="ylf-auth-back"
        aria-label="返回首页"
        title="返回首页"
      >
        <span class="sm:hidden">返回</span>
        <span class="hidden sm:inline">返回首页</span>
      </AppButton>
    </div>

    <!-- 短状态和长设备码都从安全区下方开始，内容超高时由页面自然滚动。 -->
    <main class="ylf-auth-main relative z-10 flex min-h-screen min-h-dvh flex-col items-center justify-start px-4 pt-[calc(env(safe-area-inset-top)_+_5rem)] pb-[calc(env(safe-area-inset-bottom)_+_1rem)] sm:px-6 sm:pb-6 sm:pt-[clamp(4.75rem,8vh,7rem)]">
      <slot v-if="boarding" />
      <Card
        v-else
        class="ylf-auth-card ylf-liquid-surface ylf-liquid-surface--strong relative isolate mx-auto w-full max-w-sm gap-0 border py-0 ring-0"
      >
        <div class="ylf-auth-card-content relative z-10 space-y-5 p-4 sm:p-5">
          <div class="flex min-h-8 items-center justify-between gap-3 border-b border-border/60 pb-4 shadow-[0_1px_0_0_var(--ylf-liquid-specular-side)]">
            <NuxtLink to="/" class="inline-flex min-h-8 items-center gap-2 text-sm font-medium text-foreground" aria-label="云乐坊账号，返回首页">
              <YlfLogo class="h-5 w-7 text-primary" aria-hidden="true" />
              云乐坊账号
            </NuxtLink>
          </div>
          <slot />
        </div>
      </Card>
    </main>
  </div>
</template>

<style scoped>
.ylf-auth-shell {
  background-image:
    var(--ylf-paper-grain),
    radial-gradient(
      ellipse 42rem 28rem at 75% 0%,
      color-mix(in srgb, var(--cloud-sky-horizon) 28%, transparent),
      transparent 70%
    );
  background-color: var(--ylf-c-bg-soft);
  background-repeat: repeat, no-repeat;
  background-size:
    64px 64px,
    100% 100%;
}

.dark .ylf-auth-shell {
  background-image: radial-gradient(
    ellipse 42rem 28rem at 75% 0%,
    color-mix(in srgb, var(--ylf-c-brand) 9%, transparent),
    transparent 70%
  );
  background-color: var(--ylf-c-bg);
}

.ylf-auth-cloud {
  position: absolute;
  opacity: 0.6;
  filter: drop-shadow(-3px 5px 0 color-mix(in srgb, var(--ylf-paper-shadow-color) 20%, transparent));
}

.dark .ylf-auth-cloud {
  opacity: 0.22;
  filter: none;
}

.ylf-auth-cloud--near {
  top: 5rem;
  left: calc(50% - 32rem);
  width: 24rem;
}

.ylf-auth-cloud--far {
  right: calc(50% - 31rem);
  bottom: 10%;
  width: 17rem;
  opacity: 0.42;
}

.dark .ylf-auth-cloud--far {
  opacity: 0.16;
}

.ylf-auth-back {
  border: 1px solid var(--ylf-liquid-control-border);
  background-color: var(--ylf-liquid-control-bg);
  background-image: var(--ylf-liquid-sheen);
  box-shadow: var(--ylf-liquid-control-shadow);
  backdrop-filter: var(--ylf-liquid-blur);
  -webkit-backdrop-filter: var(--ylf-liquid-blur);
}

.ylf-auth-back:hover {
  background-color: var(--ylf-liquid-control-bg-hover);
}

@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .ylf-auth-back {
    background-color: var(--ylf-c-surface);
  }
}

:global(html:has(.ylf-auth-shell)) {
  scrollbar-gutter: stable;
}

.ylf-auth-card {
  overflow-anchor: none;
}

/* 矮屏仍从安全区下方开始，内容向下生长并由页面自然滚动承接。 */
@media (min-width: 640px) and (max-height: 799px) {
  .ylf-auth-main {
    padding-top: calc(env(safe-area-inset-top) + 4rem);
    padding-bottom: 1rem;
  }
}

.ylf-auth-boarding {
  --ylf-paper-grain: none;
  /* 深色模式只剩一层光晕，不沿用纸纹的 64px 平铺。 */
  background-size: 100% 100%;
  background-repeat: no-repeat;
}

.ylf-auth-boarding .ylf-auth-cloud {
  opacity: 0.35;
  filter: none;
}

.dark .ylf-auth-boarding .ylf-auth-cloud {
  opacity: 0.1;
}

@media (min-width: 640px) and (min-height: 640px) {
  .ylf-auth-boarding .ylf-auth-main {
    padding-top: clamp(6rem, 20svh, 15rem);
  }
}
</style>
