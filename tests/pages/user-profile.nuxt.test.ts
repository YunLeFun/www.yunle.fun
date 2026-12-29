// @vitest-environment nuxt
import type { Ref } from 'vue'
import type { UserProfile } from '../../app/types/social'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { clearNuxtState, useState } from '#app'
import UserProfilePage from '../../app/pages/u/[login].vue'

const h = vi.hoisted(() => ({
  useAsyncData: vi.fn(),
  getProfile: vi.fn(),
  getRelation: vi.fn(),
  getUserApps: vi.fn(),
  refresh: vi.fn(),
  route: { params: { login: '2078850644063563776' } },
  user: undefined as unknown as Ref<{ id: string } | null>,
  fetchData: undefined as unknown as Ref<UserProfile | null>,
  fetchStatus: undefined as unknown as Ref<'idle' | 'pending' | 'success' | 'error'>,
  fetchError: undefined as unknown as Ref<{ statusCode?: number, status?: number } | null>,
}))

mockNuxtImport('useRoute', () => () => h.route)
mockNuxtImport('useAsyncData', () => (...args: unknown[]) => h.useAsyncData(...args))
mockNuxtImport('useTcbAuth', () => () => ({ user: h.user }))
mockNuxtImport('useUserProfile', () => () => ({ getProfile: h.getProfile }))
mockNuxtImport('useFollow', () => () => ({ getRelation: h.getRelation }))
mockNuxtImport('useApps', () => () => ({ getUserApps: h.getUserApps }))

const profile: UserProfile = {
  userId: '2078850644063563776',
  login: null,
  nickname: 'raincither',
  avatar: null,
  description: '',
  followersCount: 0,
  followingCount: 1,
  hideFollowers: false,
  hideFollowing: false,
  notifyOnFollow: true,
  isMember: true,
}

function mountPage() {
  return mountSuspended(UserProfilePage, {
    shallow: true,
    global: {
      stubs: {
        AppContainer: { template: '<div><slot /></div>' },
        SkyHero: { name: 'SkyHero', props: ['cloudEffect'], template: '<section><slot /></section>' },
        AppSection: { props: ['title'], template: '<section><h2>{{ title }}</h2><slot name="actions" /><slot /></section>' },
        AppButton: {
          props: ['label'],
          emits: ['click'],
          template: '<button type="button" @click="$emit(\'click\')">{{ label }}</button>',
        },
        MemberAvatar: {
          name: 'MemberAvatar',
          props: ['isMember', 'equippedCloud', 'userId'],
          template: '<span data-testid="member-avatar" :data-member="isMember ? \'true\' : \'false\'" />',
        },
        AppSurfaceList: {
          props: ['apps'],
          template: '<div data-testid="app-list">{{ apps.map((app) => app.name).join(",") }}</div>',
        },
      },
    },
  })
}

describe('public user profile page', () => {
  beforeEach(() => {
    clearNuxtState()
    h.useAsyncData.mockReset()
    h.getProfile.mockReset().mockResolvedValue(null)
    h.getRelation.mockReset().mockResolvedValue(null)
    h.getUserApps.mockReset().mockResolvedValue([])
    h.refresh.mockReset().mockResolvedValue(undefined)
    h.user = ref(null)
    h.fetchData = ref(null)
    h.fetchStatus = ref('error')
    h.fetchError = ref({ statusCode: 502 })
    h.useAsyncData.mockReturnValue({
      data: h.fetchData,
      status: h.fetchStatus,
      error: h.fetchError,
      refresh: h.refresh,
    })
  })

  it('shows a retryable service error instead of claiming the user does not exist', async () => {
    const wrapper = await mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('暂时无法加载用户资料')
    expect(wrapper.text()).not.toContain('用户不存在')
    expect(h.getProfile).not.toHaveBeenCalled()
  })

  it('shows not found only for an explicit 404 response', async () => {
    h.fetchError.value = { statusCode: 404 }

    const wrapper = await mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('用户不存在')
    expect(wrapper.text()).not.toContain('暂时无法加载用户资料')
  })

  it('passes the persisted public cloud collection to the visitor display', async () => {
    const cloudAchievements = {
      items: [{ id: 'first-cloud', name: '初见云', description: '初见', condition: '首次登录', effect: 'first' as const, progress: 1, goal: 1, unlockedAt: 100 }],
      equippedId: 'first-cloud',
    }
    h.fetchData.value = { ...profile, cloudAchievements }
    h.user.value = { id: 'viewer' }
    useState('auth_user').value = { id: 'viewer' }
    useState('cloud-achievements-owner').value = 'viewer'
    useState('cloud-achievements').value = {
      items: [{ ...cloudAchievements.items[0]!, id: 'cotton-cloud', name: '棉花云', effect: 'cotton' }],
      equippedId: 'cotton-cloud',
    }
    h.fetchStatus.value = 'success'
    h.fetchError.value = null
    const wrapper = await mountPage()
    const collection = wrapper.findComponent({ name: 'CloudAchievementCollection' })
    expect(collection.exists()).toBe(true)
    expect(collection.props('collection')).toEqual(cloudAchievements)
    expect(collection.props('title')).toBe('Ta 的天空')
    expect(collection.props('editable')).toBe(false)
    expect(wrapper.findComponent({ name: 'MemberAvatar' }).props('equippedCloud')).toEqual(cloudAchievements.items[0])
    expect(wrapper.findComponent({ name: 'SkyHero' }).props('cloudEffect')).toBe('first')
    wrapper.unmount()
  })

  it('renders a uid-based profile without requiring a CloudBase browser session', async () => {
    h.fetchData.value = profile
    h.fetchStatus.value = 'success'
    h.fetchError.value = null

    const wrapper = await mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('raincither')
    expect(h.getProfile).not.toHaveBeenCalled()
    const [keyGetter] = h.useAsyncData.mock.calls[0] as [() => string]
    expect(keyGetter()).toBe(`public-profile:${profile.userId}`)
  })

  it('enables pointer feedback in the sky only for member avatars', async () => {
    h.fetchData.value = profile
    h.fetchStatus.value = 'success'
    h.fetchError.value = null

    const wrapper = await mountPage()
    await flushPromises()

    const avatar = wrapper.get('[data-testid="member-avatar"]')
    expect(wrapper.findComponent({ name: 'MemberAvatar' }).props('userId')).toBe(profile.userId)
    expect(avatar.attributes('data-member')).toBe('true')
    expect(avatar.attributes('data-hero-interactive')).toBeDefined()

    h.fetchData.value = { ...profile, isMember: false }
    await flushPromises()
    expect(avatar.attributes('data-member')).toBe('false')
    expect(avatar.attributes('data-hero-interactive')).toBeUndefined()
    wrapper.unmount()
  })

  it('retries the same public endpoint after a transient failure', async () => {
    const wrapper = await mountPage()
    await flushPromises()

    await wrapper.get('button').trigger('click')
    expect(h.refresh).toHaveBeenCalledOnce()
  })

  it('loads viewer relation only after the restored user session becomes available', async () => {
    h.fetchData.value = profile
    h.fetchStatus.value = 'success'
    h.fetchError.value = null

    await mountPage()
    await flushPromises()
    expect(h.getRelation).not.toHaveBeenCalled()

    h.user.value = { id: 'viewer-user' }
    await flushPromises()

    expect(h.getRelation).toHaveBeenCalledWith(profile.userId)
  })

  it('renders only the homepage apps returned by the apps platform projection', async () => {
    const profileWithLogin = { ...profile, login: 'alice' }
    h.fetchData.value = profileWithLogin
    h.fetchStatus.value = 'success'
    h.fetchError.value = null
    h.getUserApps.mockResolvedValue([{
      _id: 'public-app',
      ownerLogin: 'alice',
      name: '公开主页作品',
      slug: 'public-home-work',
      isPublic: true,
      audience: 'public',
      createdAt: 1,
      updatedAt: 2,
    }])

    const wrapper = await mountPage()
    await flushPromises()

    expect(h.getUserApps).toHaveBeenCalledWith('alice')
    expect(wrapper.get('[data-testid="app-list"]').text()).toContain('公开主页作品')
    expect(wrapper.text()).toContain('主页应用')
  })
})
