<script setup lang="ts">
// 保留完整设备码与目标页面名称，便于用户在登录前核对去向。
const { entry, destinationName } = useAuthEntry()
const deviceCode = computed(() => entry.value.kind === 'device' ? entry.value.userCode : null)
</script>

<template>
  <div v-if="entry.kind === 'device'" class="auth-entry space-y-2">
    <div class="flex min-w-0 items-center gap-2.5">
      <span class="auth-entry__icon shrink-0" aria-hidden="true">
        <Icon name="i-lucide-monitor-smartphone" class="size-5 text-muted" />
      </span>
      <p class="min-w-0 text-sm leading-5 text-muted [overflow-wrap:anywhere]">
        登录后核对设备码并授权
      </p>
    </div>
    <div v-if="deviceCode" class="space-y-1">
      <p class="text-xs leading-5 text-muted">
        请核对桌面应用上的设备码
      </p>
      <code class="auth-entry__code" :aria-label="`设备码 ${deviceCode.split('').join(' ')}`">{{ deviceCode }}</code>
    </div>
  </div>
  <p v-else-if="entry.kind === 'page'" class="text-sm leading-6 text-muted">
    {{ destinationName ? `登录后前往${destinationName}` : '登录后回到刚才的页面' }}
  </p>
</template>

<style scoped>
.auth-entry__icon {
  --app-icon-size: 2rem;

  display: grid;
  width: 2rem;
  height: 2rem;
  place-items: center;
}

.auth-entry__code {
  display: inline-block;
  color: var(--ylf-c-text);
  font-family: var(--ylf-font-mono);
  font-size: 1.125rem;
  font-weight: 600;
  letter-spacing: 0.16em;
  max-width: 100%;
  overflow-wrap: anywhere;
}
</style>
