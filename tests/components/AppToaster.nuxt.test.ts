// @vitest-environment nuxt
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import AppToastHost from '../../app/components/AppToastHost.vue'
import { useAppToast } from '../../app/composables/useAppToast'

const ToastHarness = defineComponent({
  components: { AppToastHost },
  setup() {
    const toast = useAppToast()
    toast.clear()

    function notify() {
      toast.add({
        title: '保存成功',
        description: '资料已经更新',
        color: 'success',
        action: {
          label: '联系客服',
          href: 'https://support.yunle.fun/contact',
          target: '_blank',
        },
      })
    }

    return { notify }
  },
  template: `
    <div>
      <button type="button" @click="notify">显示通知</button>
      <AppToastHost />
    </div>
  `,
})

describe('app toaster', () => {
  it('keeps reka-ui toast viewport mounted before and after notifications and exposes an accessible close action', { timeout: 10_000 }, async () => {
    const wrapper = await mountSuspended(ToastHarness)

    await flushPromises()
    await vi.waitFor(() => expect(document.body.querySelector('[data-slot="toast-viewport"]')).not.toBeNull(), { timeout: 5000 })

    const initialViewport = document.body.querySelector<HTMLElement>('[data-slot="toast-viewport"]')
    expect(initialViewport).not.toBeNull()
    expect(initialViewport?.textContent?.trim()).toBe('')

    await wrapper.get('button').trigger('click')
    await flushPromises()

    const viewport = document.body.querySelector<HTMLElement>('[data-slot="toast-viewport"]')
    expect(viewport).toBe(initialViewport)
    expect(viewport?.closest('[role="region"]')?.parentElement).toBe(document.body)
    expect(viewport?.classList.contains('z-[100]')).toBe(true)
    expect(viewport?.textContent).toContain('保存成功')
    expect(viewport?.textContent).toContain('资料已经更新')

    const action = viewport?.querySelector<HTMLAnchorElement>('a[href="https://support.yunle.fun/contact"]')
    expect(action?.textContent).toContain('联系客服')
    expect(action?.target).toBe('_blank')
    expect(action?.rel).toBe('noopener noreferrer')
    expect(viewport?.querySelector('[aria-label="关闭通知"]')).not.toBeNull()

    useAppToast().clear()
    await flushPromises()
    expect(document.body.querySelector('[data-slot="toast-viewport"]')).toBe(initialViewport)

    wrapper.unmount()
  })
})
