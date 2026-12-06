<script setup lang="ts">
withDefaults(defineProps<{
  presentation?: 'responsive' | 'labeled'
}>(), {
  presentation: 'responsive',
})
</script>

<template>
  <div class="flex items-center gap-2">
    <NuxtLink
      to="/login"
      data-slot="button"
      data-variant="outline"
      data-size="default"
      class="h-10 shrink-0 items-center justify-center gap-2 rounded-[var(--ylf-radius)] border border-input bg-background bg-clip-padding px-4 text-sm font-medium whitespace-nowrap transition-all duration-150 outline-none select-none hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 active:translate-y-px dark:bg-input/20 dark:hover:bg-input/40"
      :class="presentation === 'labeled' ? 'inline-flex' : 'hidden lg:inline-flex'"
    >
      登录
    </NuxtLink>
    <NuxtLink
      to="/login"
      aria-label="登录"
      data-slot="button"
      data-variant="ghost"
      data-size="icon-lg"
      class="inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--ylf-radius)] border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all duration-150 outline-none select-none hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 active:translate-y-px dark:hover:bg-muted/50 [&_svg:not([class*=size-])]:size-5"
      :class="presentation === 'labeled' ? 'hidden' : 'lg:hidden'"
    >
      <Icon name="i-ri-login-box-line" data-icon="inline-start" aria-hidden="true" />
    </NuxtLink>
    <NuxtLink
      to="/signup"
      aria-label="注册"
      data-slot="button"
      data-variant="ghost"
      data-size="icon-lg"
      class="inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--ylf-radius)] border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all duration-150 outline-none select-none hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 active:translate-y-px dark:hover:bg-muted/50 [&_svg:not([class*=size-])]:size-5"
      :class="presentation === 'labeled' ? 'hidden' : 'lg:hidden'"
    >
      <Icon name="i-lucide-user-plus" data-icon="inline-start" aria-hidden="true" />
    </NuxtLink>
    <NuxtLink
      to="/signup"
      data-slot="button"
      data-variant="secondary"
      data-size="default"
      class="h-10 shrink-0 items-center justify-center gap-2 rounded-[var(--ylf-radius)] border border-transparent bg-secondary bg-clip-padding px-4 pr-3.5 text-sm font-medium whitespace-nowrap text-secondary-foreground transition-all duration-150 outline-none select-none hover:bg-secondary/80 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 active:translate-y-px [&_svg:not([class*=size-])]:size-4"
      :class="presentation === 'labeled' ? 'inline-flex' : 'hidden lg:inline-flex'"
    >
      注册
      <Icon name="i-lucide-arrow-right" data-icon="inline-end" aria-hidden="true" />
    </NuxtLink>
  </div>
</template>
