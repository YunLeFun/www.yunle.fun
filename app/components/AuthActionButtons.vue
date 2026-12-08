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
      class="ylf-liquid-control shrink-0 items-center justify-center gap-2 border bg-clip-padding px-4 text-sm font-medium whitespace-nowrap text-foreground transition-all duration-150 outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 active:translate-y-px"
      :class="[
        presentation === 'labeled' ? 'inline-flex' : 'hidden lg:inline-flex',
        layout === 'grid' && presentation === 'labeled'
          ? 'h-11 w-full rounded-[12px]'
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
      class="ylf-ink-control shrink-0 items-center justify-center gap-2 border border-transparent bg-clip-padding px-4 pr-3.5 text-sm font-medium whitespace-nowrap transition-all duration-150 outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 active:translate-y-px [&_svg:not([class*=size-])]:size-4"
      :class="[
        presentation === 'labeled' ? 'inline-flex' : 'hidden lg:inline-flex',
        layout === 'grid' && presentation === 'labeled'
          ? 'h-11 w-full rounded-[12px]'
          : 'h-10 rounded-[var(--ylf-radius)]',
      ]"
    >
      注册
      <Icon name="i-lucide-arrow-right" data-icon="inline-end" aria-hidden="true" />
    </NuxtLink>
  </div>
</template>
