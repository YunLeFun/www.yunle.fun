<template>
  <!-- 页头首屏占位不需要加载整组交互组件。圆角由调用方的工具类覆盖。 -->
  <div data-slot="skeleton" class="app-skeleton animate-pulse bg-muted" />
</template>

<style scoped>
@layer components {
  .app-skeleton {
    border-radius: var(--radius-md);
  }
}
</style>
