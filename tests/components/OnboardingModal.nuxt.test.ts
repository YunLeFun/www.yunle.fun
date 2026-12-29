// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import OnboardingModal from '../../app/components/OnboardingModal.vue'

// 可变 mock 容器：mockNuxtImport 工厂在组件 setup 时读取，beforeEach 里填充
const h = vi.hoisted(() => {
  const store = new Map<string, string>()
  const localStorageMock: Storage = {
    get length() {
      return store.size
    },
    clear() {
      store.clear()
    },
    getItem(key: string) {
      return store.get(key) ?? null
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null
    },
    removeItem(key: string) {
      store.delete(key)
    },
    setItem(key: string, value: string) {
      store.set(key, String(value))
    },
  }
  vi.stubGlobal('localStorage', localStorageMock)
  return { s: {} as Record<string, any> }
})

mockNuxtImport('useTcbAuth', () => () => ({
  user: h.s.user,
  needsOnboarding: h.s.needsOnboarding,
  fetchUser: h.s.fetchUser,
}))
mockNuxtImport('useUserProfile', () => () => ({ upsertMyProfile: h.s.upsertMyProfile }))
mockNuxtImport('useAvatarUpload', () => () => ({ uploadAvatar: h.s.uploadAvatar }))
mockNuxtImport('useAppToast', () => () => ({ add: h.s.toastAdd }))

function bodyText() {
  return document.body.textContent || ''
}
function queryAll<T extends Element>(sel: string): T[] {
  return Array.from(document.querySelectorAll<T>(sel))
}

describe('onboardingModal', () => {
  beforeEach(() => {
    // 未设置公开资料时，客户端展示默认昵称并引导用户编辑。
    h.s.user = ref({ id: 'u-test-1', nickname: '云游者_abcd', avatar: null })
    h.s.needsOnboarding = ref(true)
    h.s.fetchUser = vi.fn().mockResolvedValue(undefined)
    h.s.upsertMyProfile = vi.fn().mockResolvedValue({ userId: 'u-test-1', nickname: '我的新昵称' })
    h.s.uploadAvatar = vi.fn()
    h.s.toastAdd = vi.fn()
    localStorage.clear()
    document.body.innerHTML = ''
  })

  it('needsOnboarding=true 且未引导过 → 弹层弹出', async () => {
    await mountSuspended(OnboardingModal)
    await flushPromises()
    await nextTick()
    expect(bodyText()).toContain('欢迎来到云乐坊')
    expect(document.querySelector('button[aria-label="上传头像"]')).toBeTruthy()
  })

  it('该 uid 已在 localStorage 标记过 → 不再弹（防重）', async () => {
    localStorage.setItem('ylf_onboarded_u-test-1', String(1))
    await mountSuspended(OnboardingModal)
    await flushPromises()
    await nextTick()
    expect(bodyText()).not.toContain('欢迎来到云乐坊')
  })

  it('needsOnboarding=false → 不弹', async () => {
    h.s.needsOnboarding = ref(false)
    await mountSuspended(OnboardingModal)
    await flushPromises()
    await nextTick()
    expect(bodyText()).not.toContain('欢迎来到云乐坊')
  })

  it('改昵称后点「完成」→ 写 profiles、刷新用户、标记 localStorage、关闭', async () => {
    await mountSuspended(OnboardingModal)
    await flushPromises()
    await nextTick()

    // 编辑昵称输入框
    const input = queryAll<HTMLInputElement>('input').find(el => el.type !== 'file')
    expect(input, '应渲染昵称输入框').toBeTruthy()
    input!.value = '我的新昵称'
    input!.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()

    // 点「完成」按钮
    const finishBtn = queryAll<HTMLButtonElement>('button').find(b => (b.textContent || '').includes('完成'))
    expect(finishBtn, '应有「完成」按钮').toBeTruthy()
    finishBtn!.click()
    await flushPromises()

    expect(h.s.upsertMyProfile).toHaveBeenCalledWith({ nickname: '我的新昵称' })
    expect(h.s.fetchUser).toHaveBeenCalledOnce()
    expect(localStorage.getItem('ylf_onboarded_u-test-1')).toBeTruthy()
    expect(bodyText()).not.toContain('欢迎来到云乐坊')
  })

  it('只上传头像时，不把预填的默认昵称一起保存', async () => {
    const avatar = 'https://assets.yunle.fun/avatars/new.webp'
    h.s.uploadAvatar.mockResolvedValue(avatar)
    const wrapper = await mountSuspended(OnboardingModal, { global: { stubs: { AvatarCropper: true } } })
    wrapper.getComponent({ name: 'AvatarCropper' }).vm.$emit(
      'confirm',
      new File(['avatar'], 'avatar.webp', { type: 'image/webp' }),
    )
    await flushPromises()
    queryAll<HTMLButtonElement>('button').find(b => b.textContent?.includes('完成'))!.click()
    await flushPromises()

    expect(h.s.upsertMyProfile).toHaveBeenCalledExactlyOnceWith({ avatar })
    expect(h.s.fetchUser).toHaveBeenCalledOnce()
  })

  it('「以后再说」→ 不写回、标记 localStorage、关闭', async () => {
    await mountSuspended(OnboardingModal)
    await flushPromises()
    await nextTick()

    const skipBtn = queryAll<HTMLButtonElement>('button').find(b => (b.textContent || '').includes('以后再说'))
    expect(skipBtn, '应有「以后再说」按钮').toBeTruthy()
    skipBtn!.click()
    await flushPromises()

    expect(h.s.upsertMyProfile).not.toHaveBeenCalled()
    expect(localStorage.getItem('ylf_onboarded_u-test-1')).toBeTruthy()
    expect(bodyText()).not.toContain('欢迎来到云乐坊')
  })

  it('资料保存失败时保留弹层并显示错误', async () => {
    h.s.upsertMyProfile.mockResolvedValue(null)
    await mountSuspended(OnboardingModal)
    await flushPromises()
    await nextTick()

    const input = queryAll<HTMLInputElement>('input').find(el => el.type !== 'file')
    expect(input).toBeTruthy()
    input!.value = '我的新昵称'
    input!.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()

    const finishBtn = queryAll<HTMLButtonElement>('button').find(b => (b.textContent || '').includes('完成'))
    expect(finishBtn).toBeTruthy()
    finishBtn!.click()
    await flushPromises()

    expect(h.s.fetchUser).not.toHaveBeenCalled()
    expect(localStorage.getItem('ylf_onboarded_u-test-1')).toBeNull()
    expect(bodyText()).toContain('欢迎来到云乐坊')
    expect(h.s.toastAdd).toHaveBeenLastCalledWith(expect.objectContaining({
      title: '保存失败',
      description: '保存资料失败，请稍后重试',
      color: 'error',
    }))
  })

  it('点击「安全设置」会先保存未保存的昵称修改，成功后关闭并标记完成；保存失败则保留弹层', async () => {
    const router = useRouter()
    const pushSpy = vi.spyOn(router, 'push').mockResolvedValue(undefined)
    await mountSuspended(OnboardingModal)
    await flushPromises()
    await nextTick()

    const input = queryAll<HTMLInputElement>('input').find(el => el.type !== 'file')
    expect(input).toBeTruthy()
    input!.value = '安全设置新昵称'
    input!.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()

    const securityBtn = document.querySelector<HTMLButtonElement>('[data-testid="onboarding-security-link"]')
    expect(securityBtn).toBeTruthy()

    h.s.upsertMyProfile.mockResolvedValueOnce(null)
    securityBtn!.click()
    await flushPromises()
    expect(localStorage.getItem('ylf_onboarded_u-test-1')).toBeNull()
    expect(pushSpy).not.toHaveBeenCalled()

    h.s.upsertMyProfile.mockResolvedValueOnce({ userId: 'u-test-1', nickname: '安全设置新昵称' })
    securityBtn!.click()
    await flushPromises()
    expect(h.s.upsertMyProfile).toHaveBeenLastCalledWith(expect.objectContaining({ nickname: '安全设置新昵称' }))
    expect(pushSpy).toHaveBeenCalledWith('/settings?tab=security')
    expect(localStorage.getItem('ylf_onboarded_u-test-1')).toBeTruthy()
    pushSpy.mockRestore()
  })
})
