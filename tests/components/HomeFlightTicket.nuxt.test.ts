// @vitest-environment nuxt
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import HomeFlightTicket from '../../app/components/home/HomeFlightTicket.vue'
import { ssoExplorerApps } from '../../app/config/sso-explorer'

describe('homepage paper plane ticket', () => {
  it('offers all registered destinations once per round without opening them automatically', async () => {
    const wrapper = await mountSuspended(HomeFlightTicket, {
      props: { open: true },
      global: {
        stubs: {
          AppModal: { props: ['open'], template: '<div v-if="open"><slot /></div>' },
        },
      },
    })

    const origins = new Set<string>()
    let last = ''
    for (const _app of ssoExplorerApps) {
      const link = wrapper.get('a')
      const origin = link.attributes('href')!
      const destination = ssoExplorerApps.find(app => app.origin === origin)
      expect(destination).toBeDefined()
      expect(wrapper.get('[aria-live="polite"]').text()).toContain(destination!.name)
      expect(wrapper.text()).toContain(destination!.description)
      expect(link.attributes('target')).toBe('_blank')
      expect(link.attributes('rel')).toBe('noopener noreferrer')
      expect(origins.has(origin)).toBe(false)
      origins.add(origin)
      last = origin
      await wrapper.get('button').trigger('click')
    }
    expect(origins.size).toBe(ssoExplorerApps.length)
    expect(wrapper.get('a').attributes('href')).not.toBe(last)

    const previous = wrapper.get('a').attributes('href')
    await wrapper.setProps({ open: false })
    expect(wrapper.find('a').exists()).toBe(false)
    await wrapper.setProps({ open: true })
    expect(wrapper.get('a').attributes('href')).not.toBe(previous)
    wrapper.unmount()
  })
})
