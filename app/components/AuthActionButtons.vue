<script setup lang="ts">
withDefaults(defineProps<{
  presentation?: 'responsive' | 'labeled'
  layout?: 'row' | 'grid'
}>(), {
  presentation: 'responsive',
  layout: 'row',
})

const actions = [
  { label: '登录', to: '/login', icon: 'i-ri-login-box-line', variant: 'ghost' },
  { label: '注册', to: '/signup', icon: 'i-lucide-user-plus', variant: 'outline' },
]
</script>

<template>
  <div
    :class="layout === 'grid' && presentation === 'labeled'
      ? 'grid w-full grid-cols-2 gap-2.5'
      : 'flex items-center gap-2'"
  >
    <template v-for="action in actions" :key="action.to">
      <NuxtLink
        :to="action.to"
        data-slot="button"
        :data-variant="action.variant"
        data-size="default"
        class="auth-action shrink-0 items-center justify-center rounded-[12px] border px-4 text-sm font-medium whitespace-nowrap text-foreground transition-colors hover:bg-muted"
        :class="[
          action.variant === 'outline' ? 'auth-action--signup border-input' : 'border-transparent',
          presentation === 'labeled' ? 'inline-flex' : 'hidden lg:inline-flex',
          layout === 'grid' && presentation === 'labeled' ? 'h-11 w-full' : 'h-10',
        ]"
      >
        {{ action.label }}
      </NuxtLink>
      <NuxtLink
        :to="action.to"
        :aria-label="action.label"
        data-slot="button"
        data-variant="ghost"
        data-size="icon-lg"
        class="auth-action size-11 shrink-0 items-center justify-center rounded-[12px] transition-colors hover:bg-muted"
        :class="presentation === 'labeled' ? 'hidden' : 'inline-flex lg:hidden'"
      >
        <Icon :name="action.icon" class="size-5" aria-hidden="true" />
      </NuxtLink>
    </template>
  </div>
</template>

<style scoped>
.auth-action:focus-visible {
  outline: 2px solid var(--ylf-c-brand);
  outline-offset: 2px;
}
</style>
