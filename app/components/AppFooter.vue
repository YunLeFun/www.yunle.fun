<script setup lang="ts">
import YlfLogo from './ylf/Logo.vue'
import YlfSocialIcons from './ylf/SocialIcons.global.vue'

const columns = [{
  label: '资源',
  children: [{
    label: '网站地图',
    to: '/docs/sitemap/',
  }, {
    label: '帮助',
    to: '/docs/',
  }, {
    label: '支持中心',
    to: 'https://support.yunle.fun/',
  }, {
    label: '博客',
    to: '/blog',
  }, {
    label: '日志',
    to: '/changelog',
  }],
}, {
  label: '开发者',
  children: [
    {
      label: '应用生态状态',
      to: '/developer',
    },
    {
      label: '开发者文档',
      to: 'https://docs.yunle.fun',
      target: '_blank',
    },
    {
      label: 'GitHub',
      to: 'https://github.com/YunLeFun',
      target: '_blank',
    },
  ],
}, {
  label: '关于',
  children: [
    {
      label: '服务协议',
      to: '/docs/terms-of-service',
    },
    {
      label: '隐私政策',
      to: '/docs/privacy-policy',
    },
    {
      label: '联系我们',
      to: '/docs/contact',
    },
  ],
}]

// const toast = useAppToast()

// const email = ref('')
// const loading = ref(false)

// function onSubmit() {
//   loading.value = true

//   toast.add({
//     title: 'Subscribed!',
//     description: 'You\'ve been subscribed to our newsletter.',
//   })
// }
</script>

<template>
  <div class="ylf-footer-shell">
    <!-- 纸雕云海地平线收尾：低饱和静态矢量层叠，给整页一个轻盈落地。 -->
    <div class="ylf-footer-horizon" aria-hidden="true">
      <svg class="ylf-footer-horizon__svg" viewBox="0 0 1600 44" preserveAspectRatio="none">
        <path
          class="ylf-footer-horizon__back"
          d="M0 44 L0 30 Q110 14 230 27 Q355 8 490 25 Q620 12 750 28 Q890 10 1030 26 Q1165 11 1300 26 Q1445 14 1600 28 L1600 44 Z"
        />
        <path
          class="ylf-footer-horizon__front"
          d="M0 44 L0 35 Q150 21 310 34 Q465 18 625 33 Q790 20 960 34 Q1125 19 1285 33 Q1440 22 1600 35 L1600 44 Z"
        />
      </svg>
    </div>

    <div class="relative flex items-center justify-center" aria-hidden="true">
      <div class="h-px w-full shrink-0 bg-border" />
      <span class="ylf-footer-medallion absolute inline-flex rounded-full border border-border bg-background px-3 py-1.5">
        <YlfLogo class="h-4 w-auto" />
      </span>
    </div>

    <footer>
      <div class="border-b border-border">
        <AppContainer class="grid gap-8 py-10 sm:grid-cols-3 sm:py-12">
          <section v-for="column in columns" :key="column.label" class="flex flex-col gap-3">
            <h2 class="text-sm font-semibold text-foreground">
              {{ column.label }}
            </h2>
            <nav class="flex flex-col gap-2" :aria-label="column.label">
              <NuxtLink
                v-for="item in column.children"
                :key="item.to"
                :to="item.to"
                :target="item.target"
                :rel="item.target === '_blank' ? 'noopener noreferrer' : undefined"
                class="w-fit text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                {{ item.label }}
              </NuxtLink>
            </nav>
          </section>
        </AppContainer>
      </div>

      <AppContainer class="flex flex-col gap-4 py-6 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex flex-col gap-1 text-sm text-muted-foreground">
          <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer" class="w-fit hover:underline">苏ICP备2023020936号</a>
          <p>© {{ new Date().getFullYear() }} 连云港云乐坊科技有限公司</p>
        </div>

        <YlfSocialIcons />
      </AppContainer>
    </footer>
  </div>
</template>

<style scoped>
.ylf-footer-shell {
  content-visibility: auto;
  contain-intrinsic-block-size: auto 24rem;
}

.ylf-footer-horizon {
  height: 2.25rem;
  overflow: hidden;
  pointer-events: none;
}

.ylf-footer-horizon__svg {
  display: block;
  width: 100%;
  height: 100%;
}

.ylf-footer-horizon__back {
  fill: color-mix(in srgb, var(--cloud-sky-horizon) 24%, var(--ui-bg));
}

.ylf-footer-horizon__front {
  fill: var(--ui-bg-muted);
  stroke: var(--ui-border-muted);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}

.dark .ylf-footer-horizon__back {
  fill: #111113;
}

.dark .ylf-footer-horizon__front {
  fill: #0d0d0f;
}

.ylf-footer-medallion {
  box-shadow: var(--ylf-paper-panel-shadow);
}
</style>
