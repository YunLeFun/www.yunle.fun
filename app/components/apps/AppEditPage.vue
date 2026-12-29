<script setup lang="ts">
import type { AppRecord } from '~/types/app'

import MarketDialog from '~/components/MarketDialog.vue'
import { getMyAppEditPath, matchesAppOwner, MY_APPS_PATH } from '~/utils/appRoutes'
import { clearPublicAppsClientCache } from '~/utils/public-apps-client'
import MarketPanel from './MarketPanel.vue'

const route = useRoute()
const slug = String(route.params.slug || '')
const title = slug ? '编辑应用' : '创建应用'
useSeoMeta({ title, robots: 'noindex' })
useRequireAuth()
const request = useMarket()
const { busy, error, notice, run } = useMarketAction()
const fileInput = ref<HTMLInputElement>()
const dialog = ref<InstanceType<typeof MarketDialog>>()
const form = reactive({
  slug: '',
  name: '',
  tagline: '',
  description: '',
  emoji: '📱',
  themeColor: '#007AFF',
  logo: '',
  category: '',
  githubRepo: '',
  websiteUrl: '',
  backupUrl: '',
  privacyPolicyUrl: '',
  supportUrl: '',
  kind: 'first_party',
  audience: 'owner',
  accessMode: 'public',
  releaseStage: 'stable',
})
type Icons = Partial<Record<'appIcon' | 'mark', { src: string, darkSrc?: string }>>
const icons = ref<Icons>({})
const assetRole = ref<'appIcon' | 'mark'>('appIcon')
const dark = ref(false)
function upload(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file)
    return
  run(async () => {
    const role = assetRole.value
    if (dark.value && !icons.value[role]?.src)
      throw new Error('请先上传浅色版本。')
    const bitmap = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1024
    const ctx = canvas.getContext('2d')
    try {
      if (!ctx)
        throw new Error('浏览器无法处理图片。')
      const ratio = 1024 / Math.max(bitmap.width, bitmap.height)
      const w = bitmap.width * ratio
      const h = bitmap.height * ratio
      ctx.drawImage(bitmap, (1024 - w) / 2, (1024 - h) / 2, w, h)
    }
    finally {
      bitmap.close()
    }
    const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
    if (!png || png.size > 4194304)
      throw new Error('图标转换后需在 4 MB 以内。')
    const body = new FormData()
    body.append('file', png, 'icon.png')
    body.append('assetRole', role === 'appIcon' ? 'app-icon' : 'mark')
    const { fileID } = await request<{ fileID: string }>('apps/icon-assets', { body })
    if (dark.value)
      icons.value[role] = { src: icons.value[role]!.src, darkSrc: fileID }
    else
      icons.value[role] = { ...icons.value[role], src: fileID }
  }, '图标已上传，保存应用后生效。')
}
type Owned = AppRecord & Partial<typeof form> & { latestSubmission?: { kind: string, snapshot: { iconAssets?: Icons } }, iconAssets?: Icons }
const owned = ref<Owned>()
const tags = ref('')
const hosts = ref('')
const access = ref<{ canSubmitFirstParty: boolean, thirdPartyEnabled: boolean }>()
const shortName = ref('')
const links = [
  ['websiteUrl', '应用网址'],
  ['privacyPolicyUrl', '隐私政策'],
  ['supportUrl', '支持链接'],
  ['backupUrl', '备用网址'],
  ['logo', '图标链接'],
] as const

function load() {
  return run(async () => {
    const permission = await request<NonNullable<typeof access.value>>('apps/access')
    if (slug) {
      const { app } = await request<{ app: Owned }>(`apps/mine/${encodeURIComponent(slug)}`)
      if (route.params.owner && !matchesAppOwner(app, String(route.params.owner)))
        throw new Error('此链接的作者与应用不匹配，请从我的应用进入。')
      if (!app.writeVersion)
        throw new Error('缺少应用版本，请刷新。')
      owned.value = app
      icons.value = { ...app.iconAssets ?? app.latestSubmission?.snapshot?.iconAssets }
      for (const key of Object.keys(form) as (keyof typeof form)[])
        form[key] = app[key] ?? form[key]
      form.kind = app.latestSubmission?.kind || app.kind || 'first_party'
      form.audience = app.audience || (app.isPublic ? 'public' : 'owner')
      tags.value = app.tags?.join(', ') || ''
      hosts.value = app.trustedHosts?.join(', ') || ''
      shortName.value = app.marketShortName || app.slug
    }
    access.value = permission
  })
}
onUserSession(load)

function split(value: string) {
  return value.split(/[,，\s]+/).filter(Boolean)
}
function save() {
  return run(async () => {
    const item = owned.value
    if (slug && !item?.writeVersion)
      throw new Error('请重新加载应用版本后再保存。')
    if (item?.audience === 'public' && form.audience !== 'public' && !await dialog.value?.ask('缩小可见范围会撤下公开市场中的应用，继续保存？'))
      return
    const body = { ...form, tags: split(tags.value), trustedHosts: split(hosts.value), iconAssets: icons.value }
    const path = item ? `apps/${encodeURIComponent(item._id)}/submissions` : 'apps/submissions'
    const { app } = await request<{ app: Owned }>(path, { body, version: item?.writeVersion })
    clearPublicAppsClientCache()
    if (!item) {
      await navigateTo(getMyAppEditPath(app.slug), { replace: true })
    }
    else {
      owned.value = app
      notice.value = '应用已保存'
    }
  })
}
async function publish() {
  if (!await dialog.value?.ask('将已保存的版本提交到公开市场审核？'))
    return
  run(async () => {
    const app = owned.value
    if (!app?.writeVersion)
      throw new Error('请刷新应用版本后再投稿。')
    await request(`apps/${encodeURIComponent(app._id)}/public-market`, { body: { shortName: shortName.value }, version: app.writeVersion })
    await navigateTo(MY_APPS_PATH)
  })
}
</script>

<template>
  <MarketPanel :title="title" description="管理应用资料和发布范围。" v-bind="{ busy, error, notice }">
    <div v-if="!access && !error" class="ylf-shimmer h-44 rounded-2xl" />
    <AppButton v-else-if="!access" label="重新加载" variant="soft" icon="i-lucide-refresh-cw" @click="load" />
    <div v-else-if="!access.canSubmitFirstParty" class="ylf-card panel">
      请先在 <NuxtLink to="/settings" class="text-primary">账号设置</NuxtLink> 完成手机验证。
    </div>
    <form v-else class="grid items-start gap-5 md:grid-cols-[1fr_16rem]" @submit.prevent="save">
      <fieldset :disabled="busy" class="ylf-card panel min-w-0 space-y-4">
        <h2>基本信息</h2>
        <div class="grid grid-cols-[5rem_1fr] gap-3">
          <label>图标<input v-model.trim="form.emoji" maxlength="16"></label>
          <label>应用名称<input v-model.trim="form.name" required maxlength="50" placeholder="例如 云端笔记"></label>
        </div>
        <label>应用短名<input v-model.trim="form.slug" required :readonly="!!slug" pattern="[a-z][a-z0-9\-]*" maxlength="50" placeholder="cloud-notes"></label>
        <label>一句话简介<input v-model.trim="form.tagline" maxlength="30" placeholder="用 30 个字介绍你的应用"></label>
        <label>详细介绍<textarea v-model.trim="form.description" rows="4" maxlength="300" /></label>
        <div class="grid gap-3 sm:grid-cols-2">
          <label>分类<input v-model.trim="form.category" maxlength="40" placeholder="效率"></label>
          <label>标签<input v-model="tags" placeholder="用逗号分隔，最多 10 个"></label>
        </div>
        <details class="space-y-3">
          <summary class="flex cursor-pointer list-none items-center gap-2 font-medium text-primary">
            <Icon name="i-lucide-image-plus" aria-hidden="true" class="size-4" /> 上传应用图标 <Icon name="i-lucide-chevron-down" class="ml-auto size-4" aria-hidden="true" />
          </summary>
          <div class="grid grid-cols-2 gap-3">
            <label>图标用途<select v-model="assetRole"><option value="appIcon">完整图标</option><option value="mark">主体图案</option></select></label>
            <label>外观<select v-model="dark"><option :value="false">浅色</option><option :value="true">深色</option></select></label>
          </div>
          <input ref="fileInput" type="file" hidden aria-label="选择图片" accept="image/png,image/jpeg,image/webp" @change="upload">
          <AppButton variant="soft" icon="i-lucide-image-up" label="选择图片" :disabled="busy" @click="fileInput?.click()" />
          <img v-if="dark ? icons[assetRole]?.darkSrc : icons[assetRole]?.src" :src="dark ? icons[assetRole]?.darkSrc : icons[assetRole]?.src" class="size-16 rounded-xl" alt="图标预览">
        </details>
        <h2>链接与服务</h2>
        <label v-for="([key, label], i) in links" :key="key">{{ label }}{{ i > 2 ? '（选填）' : '' }}
          <input v-model.trim="form[key]" :required="i < 3" :type="key === 'logo' ? 'text' : 'url'" :pattern="key === 'logo' ? undefined : 'https://.+'" placeholder="https://">
        </label>
        <label>GitHub 仓库（选填）<input v-model.trim="form.githubRepo" placeholder="owner/repo"></label>
        <label>信任域名（选填）<input v-model="hosts" placeholder="用逗号分隔"></label>
      </fieldset>
      <fieldset :disabled="busy" class="ylf-card panel min-w-0 space-y-4 md:sticky md:top-20">
        <div class="flex items-center gap-3">
          <img v-if="icons.appIcon?.src" :src="icons.appIcon.src" alt="" class="size-12 shrink-0 rounded-xl">
          <span v-else class="grid size-12 shrink-0 place-items-center rounded-xl text-2xl" :style="{ backgroundColor: form.themeColor }">{{ form.emoji }}</span>
          <div class="min-w-0">
            <strong class="block truncate">{{ form.name || '应用预览' }}</strong><p class="truncate text-sm text-muted">
              {{ form.tagline || form.slug }}
            </p>
          </div>
        </div>
        <label>主题色<input v-model="form.themeColor" type="color" class="h-11"></label>
        <label v-if="access.thirdPartyEnabled">类型<select v-model="form.kind"><option value="first_party">第一方</option><option value="third_party">第三方</option></select></label>
        <label>可见范围<select v-model="form.audience"><option value="owner">仅自己</option><option value="workshop">工坊成员</option><option value="public">主页公开</option></select></label>
        <label>访问方式<select v-model="form.accessMode"><option value="public">直接访问</option><option value="login_required">登录后访问</option><option value="invite_only">仅限邀请</option></select></label>
        <label>发布阶段<select v-model="form.releaseStage"><option value="stable">正式版</option><option value="beta">测试版</option></select></label>
        <p v-if="form.audience === 'public' && form.kind === 'first_party'" class="text-sm text-muted">
          公开的第一方应用需使用 yunle.fun 域名。
        </p>
        <AppButton block type="submit" icon="i-lucide-save" label="保存应用" :disabled="busy" />
      </fieldset>
    </form>
    <form v-if="owned?.audience === 'public' && access?.canSubmitFirstParty" class="ylf-card panel space-y-3" @submit.prevent="publish">
      <h2>公开市场</h2><label>市场短名<input v-model.trim="shortName" required maxlength="50"></label>
      <AppButton type="submit" icon="i-lucide-send" variant="soft" label="投稿已保存版本" :disabled="busy" />
    </form>
    <MarketDialog ref="dialog" />
  </MarketPanel>
</template>
