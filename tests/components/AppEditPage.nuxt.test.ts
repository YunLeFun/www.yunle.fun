// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AppEditPage from '../../app/components/apps/AppEditPage.vue'
import AppSelect from '../../app/components/AppSelect.vue'

const h = vi.hoisted(() => ({
  route: { path: '/profile/apps/http/edit', params: { slug: 'http' } as Record<string, string> },
  api: vi.fn(),
  navigate: vi.fn(),
}))

mockNuxtImport('useRoute', () => () => h.route)
mockNuxtImport('navigateTo', () => h.navigate)
mockNuxtImport('useRequireAuth', () => () => {})
mockNuxtImport('useMarket', () => () => h.api)
mockNuxtImport('onUserSession', () => (load: () => void) => load())

const app = {
  _id: 'app-http',
  ownerLogin: 'tester',
  slug: 'http',
  name: 'HTTP 工具',
  websiteUrl: 'https://http.yunle.fun',
  supportUrl: 'https://www.yunle.fun/support',
  privacyPolicyUrl: 'https://www.yunle.fun/privacy',
  category: '自定义分类',
  tags: ['HTTP', '网络'],
  audience: 'workshop',
  accessMode: 'login_required',
  releaseStage: 'beta',
  writeVersion: 'v1',
}

async function mountEditor() {
  const wrapper = await mountSuspended(AppEditPage, { global: { stubs: { Icon: true } } })
  await flushPromises()
  return wrapper
}

describe('application editor', () => {
  beforeEach(() => {
    h.route.path = '/profile/apps/http/edit'
    h.route.params = { slug: 'http' }
    h.api.mockReset()
    h.navigate.mockReset()
  })

  it('previews the draft and keeps theme and icon controls available without submitting', async () => {
    h.api.mockResolvedValueOnce({ canSubmitFirstParty: true }).mockResolvedValueOnce({ app })
    const wrapper = await mountEditor()
    try {
      const preview = wrapper.get('[aria-label="应用预览"]')
      const theme = wrapper.get('#app-theme-color')
      const toggle = wrapper.get('button[aria-controls="app-icon-upload"]')
      const upload = wrapper.get('#app-icon-upload')
      expect(preview.get('strong').text()).toBe(app.name)
      expect(preview.get('p').text()).toBe(app.slug)
      await wrapper.get('input[placeholder="例如 云端笔记"]').setValue('请求助手')
      await wrapper.get('input[maxlength="30"]').setValue('轻量的调试工具')
      expect(preview.get('strong').text()).toBe('请求助手')
      expect(preview.get('p').text()).toBe('轻量的调试工具')
      expect(theme.attributes('form')).toBe('app-editor')
      await wrapper.get('button[aria-label="紫色"]').trigger('click')
      expect(preview.attributes('style')).toContain('#8054F6')
      await theme.setValue('#12')
      expect(preview.attributes('style')).toContain('#007AFF')
      await theme.setValue('#123456')
      expect(preview.attributes('style')).toContain('#123456')
      expect(toggle.attributes('aria-expanded')).toBe('false')
      expect(upload.attributes('style')).toContain('display: none')
      await toggle.trigger('click')
      expect(toggle.attributes('aria-expanded')).toBe('true')
      expect(upload.attributes('style') ?? '').not.toContain('display: none')
      await toggle.trigger('click')
      expect(upload.attributes('style')).toContain('display: none')
      expect(h.api).toHaveBeenCalledTimes(2)
    }
    finally {
      wrapper.unmount()
    }
  })

  it('falls back to the app emoji if the saved preview icon fails to load', async () => {
    const icon = 'https://example.com/icon.png'
    h.api.mockResolvedValueOnce({ canSubmitFirstParty: true }).mockResolvedValueOnce({ app: { ...app, icon, emoji: '🌐' } })
    const wrapper = await mountEditor()
    try {
      const preview = wrapper.get('[aria-label="应用预览"]')
      expect(preview.get('img').attributes('src')).toBe(icon)
      await preview.get('img').trigger('error')
      expect(preview.find('img').exists()).toBe(false)
      expect(preview.text()).toContain('🌐')
    }
    finally {
      wrapper.unmount()
    }
  })

  it('associates each select with its label and saves stable values independently of the display text', async () => {
    h.api.mockResolvedValueOnce({ canSubmitFirstParty: true, thirdPartyEnabled: true })
      .mockResolvedValueOnce({ app })
      .mockResolvedValueOnce({ app: { ...app, audience: 'public', writeVersion: 'v2' } })
    const wrapper = await mountEditor()
    try {
      expect(wrapper.get('a[aria-current="location"]').attributes('href')).toBe('/profile/apps')
      expect(wrapper.get('a[aria-label="返回我的应用"]').attributes('href')).toBe('/profile/apps')
      expect(wrapper.get('input[placeholder="cloud-notes"]').attributes('readonly')).toBeDefined()
      const triggers = wrapper.findAll('button[role="combobox"]')
      expect(triggers.map(button => wrapper.get(`label[for="${button.attributes('id')}"]`).text()))
        .toEqual(['图标用途', '外观', '类型', '可见范围', '访问方式', '发布阶段'])
      expect(triggers.map(button => button.text()))
        .toEqual(['完整图标', '浅色', '第一方', '工坊成员', '登录后访问', '测试版'])
      const audience = wrapper.findAllComponents(AppSelect).find(select => select.props('modelValue') === 'workshop')!
      audience.vm.$emit('update:modelValue', 'public')
      await wrapper.get('button[aria-label="紫色"]').trigger('click')
      await wrapper.get('button[aria-label="移除标签 HTTP"]').trigger('click')
      await flushPromises()
      expect(audience.text()).toContain('主页公开')
      expect(wrapper.text()).not.toContain('投稿已保存版本')
      await wrapper.get('form#app-editor').trigger('submit')
      await flushPromises()
      expect(h.api).toHaveBeenCalledWith('apps/app-http/submissions', {
        version: 'v1',
        body: expect.objectContaining({
          category: '自定义分类',
          audience: 'public',
          accessMode: 'login_required',
          releaseStage: 'beta',
          tags: ['网络'],
          themeColor: '#8054F6',
        }),
      })
      expect(wrapper.get('[role="status"]').text()).toContain('应用已保存')
      expect(wrapper.text()).toContain('投稿已保存版本')
    }
    finally {
      wrapper.unmount()
    }
  })

  it('keeps create defaults private and hides type selection when third-party submission is disabled', async () => {
    h.route.params = {}
    h.route.path = '/profile/apps/new'
    h.api.mockResolvedValueOnce({ canSubmitFirstParty: true, thirdPartyEnabled: false }).mockResolvedValueOnce({ app })
    const wrapper = await mountEditor()
    try {
      expect(wrapper.get('h1').text()).toBe('创建应用')
      expect(wrapper.findAll('button[role="combobox"]').map(button => button.text()))
        .toEqual(['完整图标', '浅色', '仅自己', '直接访问', '正式版'])
      expect(wrapper.get('input[placeholder="cloud-notes"]').attributes('readonly')).toBeUndefined()
      expect(wrapper.get('button[form="app-editor"]').attributes('type')).toBe('submit')
      await wrapper.get('input[placeholder="例如 云端笔记"]').setValue(app.name)
      await wrapper.get('input[placeholder="cloud-notes"]').setValue(app.slug)
      const requiredLinks = wrapper.findAll('input[required][type="url"]')
      expect(requiredLinks).toHaveLength(3)
      for (const link of requiredLinks)
        await link.setValue(app.websiteUrl)
      await wrapper.get('form#app-editor').trigger('submit')
      await flushPromises()
      expect(h.api).toHaveBeenCalledWith('apps/submissions', expect.objectContaining({
        body: expect.objectContaining({ name: app.name, slug: app.slug, audience: 'owner', kind: 'first_party' }),
      }))
      expect(h.navigate).toHaveBeenCalledWith('/profile/apps/http/edit', { replace: true })
    }
    finally {
      wrapper.unmount()
    }
  })

  it('handles tag paste, duplicate removal and blur, and blocks invalid tags until corrected', async () => {
    h.api.mockResolvedValueOnce({ canSubmitFirstParty: true }).mockResolvedValueOnce({ app }).mockResolvedValueOnce({ app: { ...app, writeVersion: 'v2' } })
    const wrapper = await mountEditor()
    try {
      const input = wrapper.get('input[data-slot="tags-input"]')
      const form = wrapper.get('form#app-editor')
      const longTag = 'a'.repeat(25)
      await input.trigger('paste', { clipboardData: { getData: () => `HTTP,工具，日常 ${longTag}` } })
      await form.trigger('submit')
      expect(h.api).toHaveBeenCalledTimes(2)
      expect(wrapper.get('[role="alert"]').text()).toContain('24 个字符')
      expect(input.attributes('aria-describedby')).toBe(wrapper.get('[role="alert"]').attributes('id'))
      await wrapper.get(`button[aria-label="移除标签 ${longTag}"]`).trigger('click')
      await input.trigger('paste', { clipboardData: { getData: () => '1 2 3 4 5 6' } })
      await input.setValue('最后一个')
      await input.trigger('blur')
      await form.trigger('submit')
      expect(h.api).toHaveBeenCalledTimes(2)
      expect(wrapper.get('[role="alert"]').text()).toContain('最多添加 10 个标签')
      await wrapper.get('button[aria-label="移除标签 6"]').trigger('click')
      expect(wrapper.find('[role="alert"]').exists()).toBe(false)
      await form.trigger('submit')
      await flushPromises()
      expect(h.api).toHaveBeenLastCalledWith('apps/app-http/submissions', expect.objectContaining({
        body: expect.objectContaining({ tags: ['HTTP', '网络', '工具', '日常', '1', '2', '3', '4', '5', '最后一个'] }),
      }))
    }
    finally {
      wrapper.unmount()
    }
  })

  it('reveals invalid optional links and keeps their values when the section collapses', async () => {
    h.api.mockResolvedValueOnce({ canSubmitFirstParty: true }).mockResolvedValueOnce({ app }).mockResolvedValueOnce({ app: { ...app, writeVersion: 'v2' } })
    const wrapper = await mountEditor()
    try {
      const toggle = wrapper.get('button[aria-controls="app-optional-links"]')
      const backup = wrapper.get('#app-optional-links input[type="url"]')
      expect(toggle.attributes('aria-expanded')).toBe('false')
      // Simulate the mobile breakpoint in the layout-free DOM.
      vi.spyOn(backup.element, 'getClientRects').mockReturnValueOnce({ length: 0 } as DOMRectList)
      await backup.trigger('invalid')
      expect(toggle.attributes('aria-expanded')).toBe('true')
      await backup.setValue('https://backup.yunle.fun')
      await wrapper.get('input[placeholder="owner/repo"]').setValue('YunLeFun/http')
      await toggle.trigger('click')
      expect(toggle.attributes('aria-expanded')).toBe('false')
      await wrapper.get('form#app-editor').trigger('submit')
      await flushPromises()
      expect(h.api).toHaveBeenLastCalledWith('apps/app-http/submissions', expect.objectContaining({
        body: expect.objectContaining({ backupUrl: 'https://backup.yunle.fun', githubRepo: 'YunLeFun/http' }),
      }))
    }
    finally {
      wrapper.unmount()
    }
  })

  it('does not expose a save action when the app owner does not match the edit URL', async () => {
    h.route.params.owner = 'other'
    h.route.path = '/u/other/apps/http/edit'
    h.api.mockResolvedValueOnce({ canSubmitFirstParty: true }).mockResolvedValueOnce({ app })
    const wrapper = await mountEditor()
    try {
      expect(wrapper.get('[role="alert"]').text()).toContain('作者与应用不匹配')
      expect(wrapper.find('form').exists()).toBe(false)
      expect(wrapper.text()).not.toContain('保存应用')
    }
    finally {
      wrapper.unmount()
    }
  })
})
