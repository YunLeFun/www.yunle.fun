// @vitest-environment nuxt
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import AchievementCloud from '../../app/components/achievements/AchievementCloud.vue'
import CloudAchievementSky from '../../app/components/achievements/CloudAchievementSky.vue'
import SkyHero from '../../app/components/SkyHero.vue'

describe('profile cloud atmosphere', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('applies the equipped cloud to the sky and foreground clouds, then restores the default on removal', async () => {
    const wrapper = await mountSuspended(SkyHero, { props: { cloudEffect: 'rainbow' }, shallow: true })
    expect(wrapper.attributes('data-cloud-effect')).toBe('rainbow')
    expect(wrapper.getComponent(CloudAchievementSky).props('effect')).toBe('rainbow')
    expect(wrapper.findAllComponents(AchievementCloud).map(cloud => cloud.props('effect'))).toEqual(['rainbow', 'rainbow'])
    await wrapper.setProps({ cloudEffect: 'sunset' })
    expect(wrapper.getComponent(CloudAchievementSky).props('effect')).toBe('sunset')
    await wrapper.setProps({ cloudEffect: null })
    expect(wrapper.attributes('data-cloud-effect')).toBeUndefined()
    expect(wrapper.findComponent(CloudAchievementSky).exists()).toBe(false)
    expect(wrapper.findAllComponents(AchievementCloud)).toHaveLength(0)
    wrapper.unmount()
  })

  it('toggles .is-paused on .ylf-sky-hero when scrolled out of view and defines pause styles', async () => {
    let observerCallback: IntersectionObserverCallback | undefined
    class MockIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        observerCallback = cb
      }

      observe() {}
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)

    const wrapper = await mountSuspended(SkyHero, { shallow: true })
    await nextTick()

    const hero = wrapper.get('.ylf-sky-hero')
    expect(hero.classes()).not.toContain('is-paused')

    observerCallback?.(
      [{ isIntersecting: false } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    )
    await nextTick()
    expect(hero.classes()).toContain('is-paused')

    observerCallback?.(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    )
    await nextTick()
    expect(hero.classes()).not.toContain('is-paused')

    const source = await readFile(resolve(process.cwd(), 'app/components/SkyHero.vue'), 'utf8')
    expect(source).toContain('.ylf-sky-hero.is-paused .ylf-sky-hero__drift')
    expect(source).toContain('.ylf-sky-hero.is-paused .ylf-sky-hero__stars')
    expect(source).toContain('animation-play-state: paused !important;')

    wrapper.unmount()
  })
})
