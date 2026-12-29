<script setup lang="ts">
import type { DeviceRequestDetails } from '~/composables/useDeviceAuthorization'
import { CheckIcon, MonitorSmartphoneIcon } from '@lucide/vue'

defineProps<{ device: DeviceRequestDetails, account: string }>()

const heading = useTemplateRef('heading')
onMounted(() => heading.value?.focus())

const SCOPE_LABELS: Record<string, string> = {
  'membership:read': '读取你的会员等级与到期时间',
  'ai:usage': '读取你的 AI 点数余额、累计消耗及小云的模型用量记录。此权限不能调用模型或扣除点数。',
  'ai:writing': '在你主动使用写作助手时发送文章给模型，并按实际用量扣除你的 AI 点数',
  'ai:theme': '在你主动生成或调整主题时发送必要的主题源码与演示内容给模型，并按实际用量扣除你的 AI 点数',
  'ai:agent': '允许此小云云端实例将对话和工具结果发送给模型，按实际用量扣除你的 AI 点数；连接此实例的手机、Mac 和 QQ 共用此授权，可在设备管理撤销',
}
</script>

<template>
  <div class="space-y-4 [overflow-wrap:anywhere]">
    <div class="flex items-center gap-3">
      <MonitorSmartphoneIcon class="size-8 shrink-0 text-primary" aria-hidden="true" />
      <div class="min-w-0">
        <h1 ref="heading" tabindex="-1" class="ylf-title">
          授权 <bdi>{{ device.displayName || '桌面应用' }}</bdi>
        </h1>
        <p class="mt-1 text-sm leading-5 text-muted">
          以 <bdi class="font-medium text-foreground">{{ account }}</bdi> 的身份登录
        </p>
      </div>
    </div>

    <dl class="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-1 rounded-xl border border-border/60 bg-muted/40 px-3 py-2.5 text-sm leading-6">
      <dt class="text-muted">
        授权码
      </dt>
      <dd>
        <code class="font-mono text-lg font-semibold tracking-widest" :aria-label="`授权码 ${device.userCode.split('').join(' ')}`">{{ device.userCode }}</code>
      </dd>
      <dt class="text-muted">
        设备
      </dt>
      <dd><bdi>{{ device.deviceName || '未命名设备' }}</bdi></dd>
      <dt class="text-muted">
        客户端 ID
      </dt>
      <dd class="font-mono text-xs leading-5">
        <bdi>{{ device.clientId }}</bdi>
      </dd>
    </dl>

    <div v-if="device.scope.length" class="text-sm leading-6">
      <p id="device-scopes" class="text-muted">
        此应用请求以下权限
      </p>
      <ul class="mt-2 space-y-2" aria-labelledby="device-scopes">
        <li v-for="scope in device.scope" :key="scope" class="flex items-start gap-2">
          <CheckIcon class="mt-1 size-4 shrink-0 text-muted" aria-hidden="true" />
          <span>{{ SCOPE_LABELS[scope] || scope }}</span>
        </li>
      </ul>
    </div>
    <p class="text-xs leading-5 text-muted">
      基础功能无需登录。应用仅获得{{ device.scope.length ? '上述权限' : '登录权限' }}，不含云币转账。可在账号安全设置中撤销设备授权。
    </p>
  </div>
</template>
