import type { CloudAchievement } from '../../app/types/cloud-achievements'
// @vitest-environment nuxt
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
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

  it('renders a formal assets CDN avatar URL', async () => {
    const url = 'https://assets.yunle.fun/avatars/user-1.webp'
    const wrapper = await mountSuspended(MemberAvatar, {
      props: { src: url, alt: 'Assets User' },
    })

    expect(wrapper.get('img[role="img"]').attributes('src')).toBe(url)
  })

  it.each([
    'cloud://old.bucket/avatars/user.jpg',
    'https://old.tcb.qcloud.la/avatars/user.jpg?sign=expired',
    'https://assets.yunle.fun/avatars/user.jpg?sign=expired',
    'https://assets.yunle.fun/avatars/../private.jpg',
    'https://assets.yunle.fun.example/avatars/user.jpg',
    'javascript:alert(1)',
  ])('falls back to initials for unsupported sources (%s)', async (src) => {
    const wrapper = await mountSuspended(MemberAvatar, {
      props: { src, alt: '风信子' },
    })

    expect(wrapper.find('img[role="img"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('风')
  })

  it('renders third-party avatar URLs unchanged', async () => {
    const url = 'https://avatars.githubusercontent.com/u/1?v=4'
    const wrapper = await mountSuspended(MemberAvatar, {
      props: { src: url, alt: 'GitHub User' },
    })

    expect(wrapper.get('img[role="img"]').attributes('src')).toBe(url)
  })

  it('uses one character when no avatar image is available', async () => {
    const wrapper = await mountSuspended(MemberAvatar, {
      props: { alt: '风信子' },
    })

    expect(wrapper.text()).toContain('风')
    expect(wrapper.text()).not.toContain('风信')
  })

  it('exposes an active membership marker to pointer and keyboard users', async () => {
    const wrapper = await mountSuspended(MemberAvatar, {
      props: { alt: 'Member', isMember: true },
      shallow: true,
    })

    const marker = wrapper.get('[aria-label="云乐坊会员"]')
    expect(marker.attributes('title')).toBe('云乐坊会员')
    expect(marker.attributes('role')).toBe('img')
    expect(marker.attributes('tabindex')).toBe('0')
  })
})
