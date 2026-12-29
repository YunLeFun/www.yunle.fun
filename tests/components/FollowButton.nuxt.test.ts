// @vitest-environment nuxt
import type { Ref } from 'vue'
import type { FollowRelation } from '../../app/types/social'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import FollowButton from '../../app/components/FollowButton.vue'

const h = vi.hoisted(() => ({
  user: undefined as unknown as Ref<{ id: string } | null>,
  getRelation: vi.fn(),
  follow: vi.fn(),
  unfollow: vi.fn(),
  add: vi.fn(),
  navigateTo: vi.fn(),
}))

mockNuxtImport('useTcbAuth', () => () => ({ user: h.user }))
mockNuxtImport('useFollow', () => () => h)
mockNuxtImport('useAppToast', () => () => ({ add: h.add }))
mockNuxtImport('navigateTo', () => h.navigateTo)
mockNuxtImport('useRoute', () => () => ({ path: '/apps/yunyan', fullPath: '/apps/yunyan', query: {}, hash: '' }))

const initial = { isFollowing: false, isFollowedBy: false }

function mountButton(relation: FollowRelation | null = initial) {
  return mountSuspended(FollowButton, { props: { targetId: 'creator', relation } })
}

describe('follow button', () => {
  beforeEach(() => {
    h.user = ref({ id: 'viewer' })
    h.getRelation.mockReset().mockResolvedValue(initial)
    h.follow.mockReset().mockResolvedValue({ following: true })
    h.unfollow.mockReset().mockResolvedValue({ following: false })
    h.add.mockReset()
    h.navigateTo.mockReset()
  })

  it('keeps the success label until a new mouse hover, without turning a tap into a hover', async () => {
    const wrapper = await mountButton()
    const button = wrapper.get('button')
    expect(button.text()).toBe('关注')
    expect(h.getRelation).not.toHaveBeenCalled()
    await button.trigger('pointerenter', { pointerType: 'mouse' })
    await button.trigger('click')
    await flushPromises()
    expect(h.follow).toHaveBeenCalledWith('creator')
    expect(button.text()).toBe('已关注')
    expect(button.attributes('aria-label')).toContain('取消关注')
    await button.trigger('pointerleave')
    await button.trigger('pointerenter', { pointerType: 'touch' })
    expect(button.text()).toBe('已关注')
    await button.trigger('pointerleave')
    await button.trigger('pointerenter', { pointerType: 'mouse' })
    expect(button.text()).toBe('取消关注')
    await button.trigger('click')
    await flushPromises()
    expect(h.unfollow).toHaveBeenCalledWith('creator')
    expect(button.text()).toBe('关注')
    expect(wrapper.emitted('change')).toEqual([[true], [false]])
    wrapper.unmount()
  })

  it('shows mutual follows, blocks repeated clicks and restores the prior state if unfollow fails', async () => {
    const wrapper = await mountButton({ ...initial, isFollowedBy: true })
    const button = wrapper.get('button')
    expect(button.text()).toBe('回关')
    await button.trigger('click')
    await flushPromises()
    expect(button.text()).toBe('互相关注')
    const pending = Promise.withResolvers<void>()
    h.unfollow.mockReturnValueOnce(pending.promise)
    await button.trigger('click')
    expect(button.attributes('aria-busy')).toBe('true')
    expect(button.attributes('aria-disabled')).toBe('true')
    expect(button.text()).toBe('取消中')
    await button.trigger('click')
    expect(h.unfollow).toHaveBeenCalledTimes(1)
    pending.reject(new Error('请稍后重试'))
    await flushPromises()
    expect(button.text()).toBe('互相关注')
    expect(button.attributes('aria-busy')).toBeUndefined()
    expect(h.add).toHaveBeenCalledWith(expect.objectContaining({ title: '取关失败' }))
    expect(wrapper.emitted('change')).toEqual([[true], [false], [true]])
    wrapper.unmount()
  })

  it('only confirms a successful follow and keeps it when the parent recreates the same relation', async () => {
    const pending = Promise.withResolvers<void>()
    h.follow.mockReturnValueOnce(pending.promise)
    const wrapper = await mountButton()
    const button = wrapper.get('button')
    await button.trigger('click')
    expect(button.text()).toBe('关注中')
    expect(button.attributes('data-success')).toBeUndefined()
    pending.resolve()
    await flushPromises()
    expect(button.attributes('data-success')).toBeDefined()
    await wrapper.setProps({ relation: { ...initial } })
    expect(button.text()).toBe('已关注')
    wrapper.unmount()
  })

  it('returns visitors to the current app on login and hides the action from its author', async () => {
    h.user.value = null
    const wrapper = await mountButton(null)
    await wrapper.get('button').trigger('click')
    expect(h.navigateTo).toHaveBeenCalledWith('/login?redirect=%2Fapps%2Fyunyan')
    expect(h.follow).not.toHaveBeenCalled()
    h.user.value = { id: 'creator' }
    await flushPromises()
    expect(wrapper.find('button').exists()).toBe(false)
    wrapper.unmount()
  })

  it('loads the relationship after session restoration and ignores a late response for another creator', async () => {
    h.user.value = null
    const stale = Promise.withResolvers<FollowRelation>()
    h.getRelation.mockReturnValueOnce(stale.promise).mockResolvedValueOnce({ ...initial, isFollowedBy: true })
    const wrapper = await mountButton(null)
    expect(h.getRelation).not.toHaveBeenCalled()
    h.user.value = { id: 'viewer' }
    await flushPromises()
    expect(h.getRelation).toHaveBeenCalledWith('creator')
    await wrapper.setProps({ targetId: 'another' })
    await flushPromises()
    stale.resolve({ ...initial, isFollowing: true })
    await flushPromises()
    expect(wrapper.get('button').text()).toBe('回关')
    wrapper.unmount()
  })
})
