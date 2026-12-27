// @vitest-environment nuxt
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import AppDisclosure from '../../app/components/AppDisclosure.vue'

describe('app disclosure', () => {
  it('keeps a scrolled sky menu clear of the header and repositions on resize', async () => {
    const wrapper = await mountSuspended(AppDisclosure, {
      props: { label: '切换天空时辰', side: 'top' },
    })
    const details = wrapper.get('details')
    const trigger = wrapper.get('summary')
    const panel = wrapper.get('.app-disclosure__panel')
    const bounds = vi.spyOn(trigger.element, 'getBoundingClientRect')
    Object.defineProperty(panel.element, 'scrollHeight', { value: 234 })

    bounds.mockReturnValue(new DOMRect(200, 120, 96, 44))
    details.element.setAttribute('open', '')
    await details.trigger('toggle')
    expect(panel.classes()).toContain('top-full')

    bounds.mockReturnValue(new DOMRect(200, window.innerHeight - 60, 96, 44))
    window.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(panel.classes()).toContain('bottom-full')

    await trigger.trigger('keydown', { key: 'Escape' })
    expect(details.attributes('open')).toBeUndefined()
    wrapper.unmount()
  })
})
