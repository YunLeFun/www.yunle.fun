import type { CloudAchievement } from '../../app/types/cloud-achievements'
// @vitest-environment nuxt
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { h } from 'vue'
import MemberAvatar from '../../app/components/MemberAvatar.vue'

describe('memberAvatar', () => {
  it('shows the supplied owner cosmetic alongside membership and removes it reactively', async () => {
    const cloud: CloudAchievement = { id: 'rainbow-cloud', name: '彩虹云', description: '', effect: 'rainbow', condition: '', goal: 50, progress: 50, unlockedAt: 100 }
    const wrapper = await mountSuspended(MemberAvatar, { props: { alt: 'Alice', isMember: true, equippedCloud: cloud } })
    expect(wrapper.get('[aria-label="佩戴云朵：彩虹云"]').attributes('data-cloud-effect')).toBe('rainbow')
    expect(wrapper.find('[aria-label="云乐坊会员"]').exists()).toBe(true)
    await wrapper.setProps({ equippedCloud: null })
    expect(wrapper.find('.member-avatar__cloud').exists()).toBe(false)
    expect(wrapper.find('[aria-label="云乐坊会员"]').exists()).toBe(true)
    await wrapper.setProps({ equippedCloud: { ...cloud, unlockedAt: null } })
    expect(wrapper.find('.member-avatar__cloud').exists()).toBe(false)
    wrapper.unmount()
  })

  it('replaces Xiaoyun with the loaded CDN avatar and restores it on a failed update', async () => {
    const pending: HTMLImageElement[] = []
    vi.stubGlobal('Image', class extends window.Image {
      constructor() {
        super()
        pending.push(this)
      }
    })
    onTestFinished(() => {
      vi.unstubAllGlobals()
    })
    const url = 'https://assets.yunle.fun/avatars/user-1.webp'
    const wrapper = await mountSuspended(MemberAvatar, {
      attachTo: document.body,
      props: { userId: 'user-1', src: url, alt: 'Assets User' },
    })

    expect(wrapper.get('img[role="img"]').attributes('src')).toBe(url)
    expect(pending.at(-1)?.src).toBe(url)
    pending.at(-1)!.dispatchEvent(new Event('load'))
    await flushPromises()
    expect(wrapper.get('img').isVisible()).toBe(true)
    expect(wrapper.find('[data-sky]').exists()).toBe(false)

    const missing = 'https://assets.yunle.fun/avatars/missing.webp'
    await wrapper.setProps({ src: missing })
    expect(pending.at(-1)?.src).toBe(missing)
    pending.at(-1)!.dispatchEvent(new Event('error'))
    await flushPromises()
    expect(wrapper.get('img').isVisible()).toBe(false)
    expect(wrapper.get('[data-sky="2"]').isVisible()).toBe(true)
    wrapper.unmount()
  })

  it.each([
    'cloud://old.bucket/avatars/user.jpg',
    'https://old.tcb.qcloud.la/avatars/user.jpg?sign=expired',
    'https://assets.yunle.fun/avatars/user.jpg?sign=expired',
    'https://assets.yunle.fun/avatars/../private.jpg',
    'https://assets.yunle.fun.example/avatars/user.jpg',
    'javascript:alert(1)',
  ])('shows the local Xiaoyun avatar without loading unsupported sources (%s)', async (src) => {
    const wrapper = await mountSuspended(MemberAvatar, {
      props: { src, alt: '风信子' },
    })

    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.get('[data-slot="avatar-fallback"]').attributes('aria-label')).toBe('风信子')
    wrapper.unmount()
  })

  it('renders third-party avatar URLs unchanged', async () => {
    const url = 'https://avatars.githubusercontent.com/u/1?v=4'
    const wrapper = await mountSuspended(MemberAvatar, {
      props: { src: url, alt: 'GitHub User' },
    })

    expect(wrapper.get('img[role="img"]').attributes('src')).toBe(url)
  })

  it('keeps the sky color tied to the owner across renames, sizes and membership changes', async () => {
    const wrapper = await mountSuspended(MemberAvatar, {
      props: { userId: 'user-1', alt: '风信子' },
    })
    const sky = () => wrapper.get('[data-slot="avatar-fallback"]').attributes('data-sky')
    const original = sky()
    expect(original).toBe('2')
    expect(wrapper.html()).not.toContain('user-1')
    expect(wrapper.text()).not.toContain('风')
    await wrapper.setProps({ alt: '晴空旅人', size: '3xl', isMember: true })
    expect(sky()).toBe(original)
    expect(wrapper.get('[data-slot="avatar-fallback"]').attributes('aria-label')).toBe('晴空旅人')
    await wrapper.setProps({ userId: 'user-2' })
    expect(sky()).toBe('3')
    await wrapper.setProps({ userId: 'user-1', src: 'https://assets.yunle.fun/avatars/user-1.webp' })
    expect(wrapper.get('[data-slot="avatar-image"]').attributes('src')).toBe('https://assets.yunle.fun/avatars/user-1.webp')
    await wrapper.setProps({ src: null })
    expect(sky()).toBe(original)
    wrapper.unmount()
  })

  it('uses an accessible default when both the owner and image are absent', async () => {
    const wrapper = await mountSuspended(MemberAvatar)
    const fallback = wrapper.get('[data-slot="avatar-fallback"]')
    expect(fallback.attributes('data-sky')).toBe('0')
    expect(fallback.attributes('role')).toBe('img')
    expect(fallback.attributes('aria-label')).toBe('小云默认头像')
    expect(wrapper.find('[aria-label="云乐坊会员"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps the cloud gradient scoped to each member in a list', async () => {
    const wrapper = await mountSuspended({
      render: () => h('div', [
        h(MemberAvatar, { isMember: true, size: 'xs' }),
        h(MemberAvatar, { isMember: true, size: '3xl' }),
        h(MemberAvatar, { isMember: false }),
      ]),
    })

    const markers = wrapper.findAll('[aria-label="云乐坊会员"]')
    expect(markers).toHaveLength(2)
    const ids = markers.map((marker) => {
      const id = marker.get('defs [id]').attributes('id')
      expect(marker.find(`[fill="url(#${id})"]`).exists()).toBe(true)
      return id
    })
    expect(new Set(ids).size).toBe(2)
    wrapper.unmount()
  })

  it('exposes an active membership marker to pointer and keyboard users', async () => {
    const wrapper = await mountSuspended(MemberAvatar, {
      props: { alt: 'Member', isMember: true },
    })

    const marker = wrapper.get('[aria-label="云乐坊会员"]')
    expect(wrapper.get('.member-avatar').attributes('data-member')).toBe('true')
    expect(marker.attributes('title')).toBe('云乐坊会员')
    expect(marker.attributes('role')).toBe('img')
    expect(marker.attributes('tabindex')).toBe('0')
    expect(marker.get('svg').attributes('aria-hidden')).toBe('true')

    await wrapper.setProps({ isMember: false })
    expect(wrapper.find('[aria-label="云乐坊会员"]').exists()).toBe(false)
    expect(wrapper.get('.member-avatar').attributes('data-member')).toBeUndefined()
    wrapper.unmount()
  })
})
