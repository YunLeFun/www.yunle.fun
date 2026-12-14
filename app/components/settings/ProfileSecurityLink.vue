<script setup lang="ts">
import { ArrowRightIcon, ShieldCheckIcon } from '@lucide/vue'

interface Props {
  /** Emphasize the security icon tile with the shared green accent */
  accented?: boolean
}

withDefaults(defineProps<Props>(), {
  accented: false,
})
</script>

<template>
  <NuxtLink
    to="/settings?tab=security"
    class="ylf-profile-security-link group flex min-h-14 items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-colors duration-150 hover:bg-muted/60"
  >
    <span class="flex min-w-0 items-center gap-3">
      <span
        class="flex size-9 shrink-0 items-center justify-center rounded-lg"
        :class="accented ? 'ylf-dopa-tile' : 'bg-muted text-muted-foreground'"
        :style="accented ? { '--tile': 'var(--ylf-dopa-green)' } : undefined"
      >
        <ShieldCheckIcon />
      </span>
      <span class="min-w-0">
        <span class="block text-sm font-medium text-foreground">登录与安全</span>
        <span class="mt-0.5 block truncate text-xs text-muted-foreground">手机号、邮箱和密码</span>
      </span>
    </span>
    <span class="flex shrink-0 items-center gap-1 text-sm font-medium text-primary">
      管理
      <ArrowRightIcon class="ylf-profile-security-link__arrow" />
    </span>
  </NuxtLink>
</template>

<style scoped>
.ylf-profile-security-link {
  border-color: var(--input);
}

.ylf-profile-security-link:hover {
  border-color: color-mix(in srgb, var(--primary) 32%, var(--input));
}

.ylf-profile-security-link__arrow {
  transition: translate var(--ylf-duration-slow) var(--ylf-ease-spring);
}

.ylf-profile-security-link:hover .ylf-profile-security-link__arrow {
  translate: 3px 0;
}

@media (prefers-reduced-motion: reduce) {
  .ylf-profile-security-link,
  .ylf-profile-security-link__arrow {
    transition: none;
  }
}
</style>
