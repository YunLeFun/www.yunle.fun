// @vitest-environment nuxt
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import MemberBadge from '../../app/components/MemberBadge.vue'

describe('memberBadge', () => {
  it('uses just the central star next to the nickname and restores the cloud for standalone badges', async () => {
    const wrapper = await mountSuspended(MemberBadge, { props: { variant: 'nickname' } })
    const icon = wrapper.get('.member-cloud')
    const star = icon.get('.member-cloud__star')
    expect(icon.findAll('path')).toHaveLength(1)
    expect(star.attributes('fill')).toBe(`url(#${icon.get('defs [id]').attributes('id')})`)
    expect(icon.attributes('aria-hidden')).toBe('true')
    expect(wrapper.text()).toBe('会员')
    expect(wrapper.find('[tabindex]').exists()).toBe(false)

    await wrapper.setProps({ variant: 'fill' })
    expect(wrapper.find('.member-cloud__spark').exists()).toBe(true)
    expect(wrapper.get('.member-cloud__star').attributes('fill')).toBe('var(--member-star)')
    wrapper.unmount()
  })

  it('keeps the full cloud and readable label on standalone and hero badges', async () => {
    const wrapper = await mountSuspended(MemberBadge, { props: { size: 'xs' } })
    const icon = wrapper.get('.member-cloud')
    expect(wrapper.text()).toBe('会员')
    expect(icon.attributes('aria-hidden')).toBe('true')
    expect(wrapper.find('[tabindex]').exists()).toBe(false)

    await wrapper.setProps({ variant: 'frost', label: '会员有效', size: 'md' })
    expect(wrapper.text()).toBe('会员有效')
    expect(wrapper.get('.member-cloud').element).toBe(icon.element)
    expect(wrapper.find('.member-cloud__spark').exists()).toBe(true)
    wrapper.unmount()
  })

  it('retains compact and date-only expiry text without a duplicate label', async () => {
    const wrapper = await mountSuspended(MemberBadge, {
      props: { variant: 'frost', compact: true, expireAt: Date.now() + 36 * 3_600_000 },
    })
    expect(wrapper.text()).toContain('· 剩 2 天')
    await wrapper.setProps({ compact: false, label: '', expireAt: new Date(2030, 10, 30).getTime() })
    expect(wrapper.text()).toBe('至 2030年11月30日')
    wrapper.unmount()
  })

  it('keeps the standard settings status badge separate', async () => {
    const wrapper = await mountSuspended(MemberBadge, { props: { variant: 'soft', label: '已开通' } })
    expect(wrapper.get('[data-slot="badge"]').text()).toContain('已开通')
    expect(wrapper.find('.member-cloud').exists()).toBe(false)
    wrapper.unmount()
  })
})
