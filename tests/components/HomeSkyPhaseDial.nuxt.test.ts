// @vitest-environment nuxt
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import HomeSkyPhaseDial from '../../app/components/home/HomeSkyPhaseDial.vue'
import { useSkyPhase } from '../../app/composables/useSkyPhase'

describe('home sky phase dial', () => {
  beforeEach(() => {
    sessionStorage.clear()
    delete document.documentElement.dataset.skyPhase
    useState<string | null>('sky_phase_override', () => null).value = null
    useState<string>('sky_phase_auto', () => 'day').value = 'day'
  })

  it('distinguishes automatic mode from pinned phase previews and toggles cleanly', async () => {
    const { syncAutoPhase } = useSkyPhase()
    syncAutoPhase(12)

    const wrapper = await mountSuspended(HomeSkyPhaseDial)
    await nextTick()

    const buttons = wrapper.findAll('button[data-phase]')
    expect(buttons).toHaveLength(5)

    // In auto mode, the auto button is pressed while the current auto phase carries data-current.
    expect(wrapper.get('button[data-phase="auto"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('button[data-phase="day"]').attributes('aria-pressed')).toBe('false')
    expect(wrapper.get('button[data-phase="day"]').attributes('data-current')).toBe('')

    await wrapper.get('button[data-phase="golden"]').trigger('click')
    expect(document.documentElement.dataset.skyPhase).toBe('golden')
    expect(wrapper.get('button[data-phase="golden"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('button[data-phase="auto"]').attributes('aria-pressed')).toBe('false')

    // Clicking the auto button restores automatic time-of-day sky phase.
    await wrapper.get('button[data-phase="auto"]').trigger('click')
    expect(document.documentElement.dataset.skyPhase).toBe('day')
    expect(wrapper.get('button[data-phase="auto"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('button[data-phase="golden"]').attributes('aria-pressed')).toBe('false')
  })
})
