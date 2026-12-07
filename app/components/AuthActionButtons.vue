<script setup lang="ts">
withDefaults(defineProps<{
  presentation?: 'responsive' | 'labeled'
  layout?: 'row' | 'grid'
}>(), {
  presentation: 'responsive',
  layout: 'row',
})
</script>

<template>
  <div
    :class="layout === 'grid' && presentation === 'labeled'
      ? 'grid w-full grid-cols-2 gap-2.5'
      : 'flex items-center gap-2'"
  >
    <NuxtLink
      to="/login"
      data-slot="button"
      data-variant="outline"
      data-size="default"
      class="shrink-0 items-center justify-center gap-2 border border-input bg-background bg-clip-padding px-4 text-sm font-medium whitespace-nowrap transition-all duration-150 outline-none select-none hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 active:translate-y-px dark:bg-input/20 dark:hover:bg-input/40"
      :class="[
        presentation === 'labeled' ? 'inline-flex' : 'hidden lg:inline-flex',
        layout === 'grid' && presentation === 'labeled'
          ? 'h-11 w-full rounded-[12px] border-border/80 bg-white/75 shadow-[inset_0_1px_0_0_rgb(255_255_255/85%),0_2px_8px_-4px_rgb(15_23_42/12%)] hover:bg-white/95 dark:border-white/10 dark:bg-white/[0.04] dark:shadow-[inset_0_1px_0_0_rgb(255_255_255/14%),0_4px_12px_-6px_rgb(0_0_0/55%)] dark:hover:bg-white/[0.08]'
          : 'h-10 rounded-[var(--ylf-radius)]',
      ]"
    >
      登录
    </NuxtLink>
    <NuxtLink
      to="/login"
      aria-label="登录"
      data-slot="button"
      data-variant="ghost"
      data-size="icon-lg"
      class="size-11 shrink-0 items-center justify-center rounded-[var(--ylf-radius)] border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all duration-150 outline-none select-none hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 active:translate-y-px dark:hover:bg-muted/50 [&_svg:not([class*=size-])]:size-5"
      :class="presentation === 'labeled' ? 'hidden' : 'inline-flex lg:hidden'"
    >
      <Icon name="i-ri-login-box-line" data-icon="inline-start" aria-hidden="true" />
    </NuxtLink>
    <NuxtLink
      to="/signup"
      aria-label="注册"
      data-slot="button"
      data-variant="ghost"
      data-size="icon-lg"
      class="size-11 shrink-0 items-center justify-center rounded-[var(--ylf-radius)] border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all duration-150 outline-none select-none hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 active:translate-y-px dark:hover:bg-muted/50 [&_svg:not([class*=size-])]:size-5"
      :class="presentation === 'labeled' ? 'hidden' : 'inline-flex lg:hidden'"
    >
      <Icon name="i-lucide-user-plus" data-icon="inline-start" aria-hidden="true" />
    </NuxtLink>
    <NuxtLink
      to="/signup"
      data-slot="button"
      data-variant="secondary"
      data-size="default"
      class="shrink-0 items-center justify-center gap-2 border border-transparent bg-clip-padding px-4 pr-3.5 text-sm font-medium whitespace-nowrap transition-all duration-150 outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 active:translate-y-px [&_svg:not([class*=size-])]:size-4"
      :class="[
        presentation === 'labeled' ? 'inline-flex' : 'hidden lg:inline-flex',
        layout === 'grid' && presentation === 'labeled'
          ? 'h-11 w-full rounded-[12px] bg-[#0a0a0a] text-white shadow-[inset_0_1px_0_0_rgb(255_255_255/24%),0_8px_18px_-8px_rgb(0_0_0/42%)] hover:bg-[#1f1f1f] dark:bg-[#e5e5e5] dark:text-[#0a0a0a] dark:shadow-[inset_0_1px_0_0_rgb(255_255_255/95%),0_8px_20px_-8px_rgb(0_0_0/75%)] dark:hover:bg-[#f5f5f5]'
          : 'h-10 rounded-[var(--ylf-radius)] bg-secondary text-secondary-foreground hover:bg-secondary/80',
      ]"
    >
      注册
      <Icon name="i-lucide-arrow-right" data-icon="inline-end" aria-hidden="true" />
    </NuxtLink>
  </div>
</template>
