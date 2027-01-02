<script setup lang="ts">
import type { AppRecord } from '~/types/app'

import MarketDialog from '~/components/MarketDialog.vue'
import { resolveAppIconSrc } from '~/config/app-icons'
import { getMyAppEditPath, matchesAppOwner, MY_APPS_PATH } from '~/utils/appRoutes'
import { clearOwnedAppsClientCache } from '~/utils/owned-apps-client'
import { clearPublicAppsClientCache } from '~/utils/public-apps-client'
import AppCategoryField from './AppCategoryField.vue'
import AppEditorPreview from './AppEditorPreview.vue'
import AppTagsField from './AppTagsField.vue'
import AppThemeColorField from './AppThemeColorField.vue'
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
const appearance = ref('light')
const showUpload = ref(false)
const colorMode = useColorMode()
const needsLightIcon = computed(() => appearance.value === 'dark' && !icons.value[assetRole.value]?.src)
const uploadPreview = computed(() => {
  const icon = icons.value[assetRole.value]
  return appearance.value === 'dark' ? icon?.darkSrc : icon?.src
})
function upload(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file)
    return
  run(async () => {
    const role = assetRole.value
    const dark = appearance.value === 'dark'
    if (needsLightIcon.value)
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
    if (dark)
      icons.value[role] = { src: icons.value[role]!.src, darkSrc: fileID }
    else
      icons.value[role] = { ...icons.value[role], src: fileID }
  }, '图标已上传，保存应用后生效。')
}
type Owned = AppRecord & Partial<typeof form> & { latestSubmission?: { kind: string, snapshot: { iconAssets?: Icons } }, iconAssets?: Icons }
const owned = ref<Owned>()
const previewIcon = computed(() => {
  const icon = icons.value.appIcon
  return (colorMode.value === 'dark' && icon?.darkSrc) || icon?.src || (owned.value && resolveAppIconSrc(owned.value))
})
const tags = ref<string[]>([])
const tagsField = useTemplateRef('tagsField')
const hosts = ref('')
const access = ref<{ canSubmitFirstParty: boolean, thirdPartyEnabled: boolean }>()
const shortName = ref('')
const moreLinks = ref(false)
const requiredLinks = [
  { key: 'websiteUrl', label: '应用网址' },
  { key: 'privacyPolicyUrl', label: '隐私政策' },
  { key: 'supportUrl', label: '支持链接' },
] as const

const releaseFields = [
  { key: 'kind', icon: 'i-lucide-box', label: '类型', items: [
    { value: 'first_party', label: '第一方' },
    { value: 'third_party', label: '第三方' },
  ] },
  { key: 'audience', icon: 'i-lucide-eye', label: '可见范围', items: [
    { value: 'owner', label: '仅自己' },
    { value: 'workshop', label: '工坊成员' },
    { value: 'public', label: '主页公开' },
  ] },
  { key: 'accessMode', icon: 'i-lucide-link', label: '访问方式', items: [
    { value: 'public', label: '直接访问' },
    { value: 'login_required', label: '登录后访问' },
    { value: 'invite_only', label: '仅限邀请' },
  ] },
  { key: 'releaseStage', icon: 'i-lucide-layers', label: '发布阶段', items: [
    { value: 'stable', label: '正式版' },
    { value: 'beta', label: '测试版' },
  ] },
] as const
const settings = computed(() => releaseFields.filter(field => field.key !== 'kind' || access.value?.thirdPartyEnabled))

function revealInvalidLink(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.getClientRects().length)
    return
  // WebKit cannot focus a collapsed input during the initial validation pass.
  event.preventDefault()
  moreLinks.value = true
  if (input.form?.querySelector('input:invalid') === input) {
    nextTick(() => {
      if (input.getClientRects().length)
        input.reportValidity()
    })
  }
}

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
      tags.value = app.tags?.slice() ?? []
      hosts.value = app.trustedHosts?.join(', ') || ''
      shortName.value = app.marketShortName || app.slug
    }
    access.value = permission
  })
}
onUserSession(load)

watch([form, tags, hosts], () => {
  if (!busy.value)
    notice.value = ''
})

function split(value: string) {
  return value.split(/[,，\s]+/).filter(Boolean)
}
function save() {
  if (tagsField.value && !tagsField.value.reportValidity())
    return
  return run(async () => {
    const item = owned.value
    if (slug && !item?.writeVersion)
      throw new Error('请重新加载应用版本后再保存。')
    if (item?.audience === 'public' && form.audience !== 'public' && !await dialog.value?.ask('缩小可见范围会撤下公开市场中的应用，继续保存？'))
      return
    const body = { ...form, tags: tags.value, trustedHosts: split(hosts.value), iconAssets: icons.value }
    const path = item ? `apps/${encodeURIComponent(item._id)}/submissions` : 'apps/submissions'
    const { app } = await request<{ app: Owned }>(path, { body, version: item?.writeVersion })
    clearPublicAppsClientCache()
    clearOwnedAppsClientCache()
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
    clearPublicAppsClientCache()
    clearOwnedAppsClientCache()
    await navigateTo(MY_APPS_PATH)
  })
}
</script>

<template>
  <MarketPanel :title="title" :back="MY_APPS_PATH" back-label="返回我的应用" sticky v-bind="{ busy, error, notice }">
    <template #actions>
      <AppButton
        v-if="access?.canSubmitFirstParty" type="submit" form="app-editor"
        icon="i-lucide-check" label="保存应用" :disabled="busy"
      />
    </template>

    <div v-if="!access && !error" class="ylf-shimmer h-44 rounded-2xl" />
    <AppButton v-else-if="!access" label="重新加载" variant="soft" icon="i-lucide-refresh-cw" @click="load" />
    <div v-else-if="!access.canSubmitFirstParty" class="min-w-0">
      请先在 <NuxtLink to="/settings" class="text-primary">账号设置</NuxtLink> 完成手机验证。
    </div>

    <div v-else class="app-editor">
      <form id="app-editor" @submit.prevent="save">
        <fieldset :disabled="busy">
          <section class="grid gap-y-3 sm:gap-y-3.5" aria-labelledby="app-basics">
            <h2 id="app-basics">
              基本信息
            </h2>
            <div class="editor-identity grid gap-3 sm:gap-5">
              <AppFormField label="图标">
                <AppInput v-model.trim="form.emoji" maxlength="16" class="text-center md:text-lg" />
              </AppFormField>
              <AppFormField label="应用名称" required>
                <AppInput v-model.trim="form.name" required maxlength="50" placeholder="例如 云端笔记" />
              </AppFormField>
              <AppFormField label="应用短名" :required="!slug" class="max-[375px]:col-span-full">
                <AppInput
                  v-model.trim="form.slug" required :readonly="!!slug" :icon="slug ? 'i-lucide-lock-keyhole' : undefined"
                  pattern="[a-z][a-z0-9\-]+" maxlength="50" placeholder="cloud-notes" autocapitalize="off" spellcheck="false"
                  title="至少 2 个字符，以小写字母开头，可使用小写字母、数字和连字符"
                />
              </AppFormField>
            </div>
            <AppFormField label="一句话简介">
              <AppInput v-model.trim="form.tagline" maxlength="30" placeholder="简要介绍应用的用途">
                <template #trailing>
                  <span class="pr-1 text-xs text-muted tabular-nums">{{ form.tagline.length }} / 30</span>
                </template>
              </AppInput>
            </AppFormField>
            <AppFormField label="详细介绍">
              <AppTextarea v-model.trim="form.description" rows="3" maxlength="300" placeholder="介绍主要功能和使用场景" />
            </AppFormField>
            <div class="grid gap-3 min-[29rem]:grid-cols-[9rem_minmax(0,1fr)] sm:grid-cols-[2fr_3fr] sm:gap-5">
              <AppCategoryField v-model.trim="form.category" :disabled="busy" />
              <AppTagsField ref="tagsField" v-model="tags" :disabled="busy" />
            </div>
          </section>

          <section class="editor-links grid gap-x-5 gap-y-3 sm:grid-cols-2 sm:gap-y-3.5" aria-labelledby="app-links">
            <h2 id="app-links" class="col-span-full">
              链接与服务
            </h2>
            <AppFormField v-for="{ key, label } in requiredLinks" :key="key" :label="label" required>
              <AppInput
                v-model.trim="form[key]" required type="url" pattern="https://.+" placeholder="https://"
                autocapitalize="off" spellcheck="false" title="请输入以 https:// 开头的网址"
              />
            </AppFormField>
            <div class="-my-2 sm:contents">
              <button
                type="button" :aria-expanded="moreLinks" aria-controls="app-optional-links"
                class="flex min-h-11 w-full items-center gap-2 text-sm font-medium hover:text-primary sm:hidden"
                @click="moreLinks = !moreLinks"
              >
                更多链接与域名
                <span class="text-xs font-normal text-muted">选填</span>
                <Icon name="i-lucide-chevron-down" class="size-4 text-muted motion-safe:transition-transform" :class="{ 'rotate-180': moreLinks }" aria-hidden="true" />
              </button>
              <div id="app-optional-links" class="grid gap-3 pb-2 sm:contents" :class="{ 'max-sm:hidden': !moreLinks }" @invalid.capture="revealInvalidLink">
                <AppFormField label="备用网址" class="sm:col-start-2 sm:row-start-2">
                  <AppInput
                    v-model.trim="form.backupUrl" type="url" pattern="https://.+" placeholder="https://"
                    autocapitalize="off" spellcheck="false" title="请输入以 https:// 开头的网址"
                  />
                </AppFormField>
                <AppFormField label="图标链接">
                  <AppInput v-model.trim="form.logo" placeholder="https://" autocapitalize="off" spellcheck="false" />
                </AppFormField>
                <AppFormField label="GitHub 仓库">
                  <AppInput
                    v-model.trim="form.githubRepo" placeholder="owner/repo" autocapitalize="off" spellcheck="false"
                    maxlength="160" pattern="[\w.\-]+/[\w.\-]+" title="请输入所有者和仓库名，例如 YunLeFun/http"
                  />
                </AppFormField>
                <AppFormField label="信任域名" class="col-span-full">
                  <AppInput v-model="hosts" placeholder="多个域名用逗号分隔" autocapitalize="off" spellcheck="false" />
                </AppFormField>
              </div>
            </div>
          </section>
        </fieldset>
      </form>

      <fieldset class="editor-appearance" :disabled="busy" aria-label="应用外观">
        <AppEditorPreview
          :icon="previewIcon" :emoji="form.emoji" :color="form.themeColor"
          :name="form.name" :tagline="form.tagline || form.slug"
        />
        <div class="appearance-tools">
          <AppThemeColorField v-model="form.themeColor" form="app-editor" class="flex-1" />
          <button
            type="button" class="upload-toggle" aria-label="上传应用图标"
            aria-controls="app-icon-upload" :aria-expanded="showUpload"
            @click="showUpload = !showUpload"
          >
            <Icon name="i-lucide-image-up" class="upload-icon size-5" aria-hidden="true" />
            <span class="upload-label">上传<span class="upload-detail">应用</span>图标</span>
            <Icon name="i-lucide-chevron-down" class="size-4 motion-safe:transition-transform" :class="{ 'rotate-180': showUpload }" aria-hidden="true" />
          </button>
        </div>
        <div v-show="showUpload" id="app-icon-upload" class="mt-2 grid grid-cols-2 gap-3">
          <AppFormField label="图标用途">
            <AppSelect
              v-model="assetRole" :disabled="busy"
              :items="[{ value: 'appIcon', label: '完整图标' }, { value: 'mark', label: '主体图案' }]"
            />
          </AppFormField>
          <AppFormField label="外观">
            <AppSelect
              v-model="appearance" :disabled="busy"
              :items="[{ value: 'light', label: '浅色' }, { value: 'dark', label: '深色' }]"
            />
          </AppFormField>
          <div class="actions col-span-full">
            <input ref="fileInput" type="file" hidden aria-label="选择图片" accept="image/png,image/jpeg,image/webp" @change="upload">
            <img v-if="uploadPreview" :src="uploadPreview" class="size-11 rounded-xl" alt="图标预览">
            <AppButton variant="soft" icon="i-lucide-image-up" label="选择图片" :disabled="busy || needsLightIcon" @click="fileInput?.click()" />
            <span class="text-xs text-muted">{{ needsLightIcon ? '请先上传浅色版本' : 'PNG、JPEG 或 WebP' }}</span>
          </div>
        </div>
      </fieldset>

      <aside class="editor-publishing" aria-label="应用发布">
        <fieldset class="editor-release" :disabled="busy">
          <h2>发布设置</h2>
          <AppFormField v-for="setting in settings" :key="setting.key" class="editor-setting" :label="setting.label">
            <Icon :name="setting.icon" aria-hidden="true" class="setting-icon size-[1.125rem]" />
            <AppSelect v-model="form[setting.key]" :items="setting.items" :disabled="busy" />
          </AppFormField>
          <p v-if="form.audience === 'public' && form.kind === 'first_party'" class="mt-2 text-sm leading-5 text-muted">
            公开的第一方应用需使用 yunle.fun、yunyoujun.cn 或其子域名。
          </p>
        </fieldset>
        <form v-if="owned?.audience === 'public'" class="editor-public grid gap-3.5" @submit.prevent="publish">
          <h2>公开市场</h2>
          <AppFormField label="市场短名">
            <AppInput v-model.trim="shortName" required maxlength="50" :disabled="busy" autocapitalize="off" spellcheck="false" />
          </AppFormField>
          <AppButton type="submit" icon="i-lucide-send" variant="soft" color="neutral" label="投稿已保存版本" :disabled="busy" />
        </form>
      </aside>
    </div>
    <MarketDialog ref="dialog" />
  </MarketPanel>
</template>

<style scoped>
.app-editor {
  --editor-gap: 1.25rem;
  display: grid;
  align-items: start;
  gap: var(--editor-gap);
  grid-template-columns: minmax(0, 1fr);
}

.app-editor > *,
.app-editor fieldset {
  min-width: 0;
}

.editor-identity {
  grid-template-columns: 3.25rem minmax(0, 1.2fr) minmax(0, 1fr);
}

.editor-appearance {
  order: -1;
  container-type: inline-size;
}

.appearance-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: clamp(0.375rem, 2.75cqi, 1rem);
  margin-top: 0.5rem;
}

.upload-toggle {
  display: flex;
  flex: none;
  align-items: center;
  gap: 0.375rem;
  min-height: 2.75rem;
  font-size: 0.875rem;
  border-radius: var(--market-radius);
  cursor: pointer;
}

.upload-toggle:hover {
  color: var(--ui-primary);
}

.upload-icon {
  display: none;
}

@container (width < 28rem) {
  .upload-detail {
    display: none;
  }
}

@container (20.25rem <= width < 22.375rem) {
  .upload-label {
    display: none;
  }

  .upload-toggle {
    min-width: 2.75rem;
    justify-content: center;
  }

  .upload-icon {
    display: block;
  }
}

@container (width < 20.25rem) {
  .appearance-tools {
    display: grid;
    grid-template-columns: auto auto 1fr;
    row-gap: 0;
  }

  .upload-toggle {
    justify-self: end;
  }
}

.editor-links,
.editor-public {
  margin-top: var(--editor-gap);
}

.editor-release h2 {
  margin-bottom: 0.5rem;
}

/* The select spans the row so tapping its label or icon also opens the menu. */
.editor-setting {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: center;
}

.editor-setting :deep([data-slot='field-label']),
.setting-icon {
  grid-area: 1/1;
  width: auto;
  z-index: 1;
  justify-self: start;
  pointer-events: none;
}

.editor-setting :deep([data-slot='field-label']) {
  margin-inline-start: 2.25rem;
}

.setting-icon {
  margin-inline-start: 0.375rem;
  color: var(--ui-text-muted);
}

.editor-setting :deep([data-slot='select-trigger']) {
  grid-area: 1/1;
  min-height: 2.875rem;
  padding-inline: 7.5rem 0.375rem;
  gap: 0.625rem;
  background: transparent;
  cursor: pointer;
}

.editor-setting :deep([data-slot='select-trigger']:is(:hover, [data-state='open'])) {
  background: var(--market-field);
}

.editor-setting :deep([data-slot='select-value']) {
  justify-content: end;
}

@media (width < 375px) {
  .editor-identity {
    grid-template-columns: 3.25rem minmax(0, 1fr);
  }
}

@media (width < 40rem) {
  .app-editor :deep([data-slot='textarea']) {
    height: 5rem;
  }

  .editor-links :deep([data-slot='field']) {
    display: grid;
    align-items: center;
    grid-template-columns: 5rem minmax(0, 1fr);
  }
}

@media (min-width: 40rem) {
  .app-editor {
    --editor-gap: 1.5rem;
  }

  .editor-identity {
    grid-template-columns: 4.25rem minmax(0, 1.2fr) minmax(0, 1fr);
  }

  .editor-links,
  .editor-public {
    padding-top: 1.25rem;
    border-top: 1px solid var(--ui-border);
  }
}

@media (min-width: 56rem) {
  .app-editor {
    grid-template-columns: minmax(0, 1.53fr) minmax(20rem, 1fr);
    grid-template-rows: auto 1fr;
    column-gap: clamp(2rem, 3.5vw, 3.25rem);
    row-gap: 1rem;
  }

  #app-editor {
    grid-area: 1 / 1 / 3 / 2;
  }

  .editor-appearance {
    order: 0;
  }

  .appearance-tools {
    margin-top: 1rem;
  }

  .editor-release {
    padding-top: 1.25rem;
    border-top: 1px solid var(--ui-border);
  }
}
</style>
