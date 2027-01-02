// @vitest-environment nuxt
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import StarsBg from '../../app/components/StarsBg.vue'

describe('starsBg offscreen pause and reduced-motion guards', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('starts paused offscreen, resumes when intersecting, and pauses again when leaving the viewport', async () => {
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

    const wrapper = await mountSuspended(StarsBg)
    await nextTick()

    const root = wrapper.get('.stars-bg')
    expect(root.classes()).toContain('is-paused')

    observerCallback?.(
      [{ isIntersecting: true, time: 10 } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    )
    await nextTick()
    expect(root.classes()).not.toContain('is-paused')

    observerCallback?.(
      [{ isIntersecting: false, time: 20 } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    )
    await nextTick()
    expect(root.classes()).toContain('is-paused')

    wrapper.unmount()
  })

  it('pauses .star-layer offscreen, disables animations under prefers-reduced-motion, and uses hydrate-on-visible on /developer', async () => {
    const [starsSource, developerSource] = await Promise.all([
      readFile(resolve(process.cwd(), 'app/components/StarsBg.vue'), 'utf8'),
      readFile(resolve(process.cwd(), 'app/pages/developer/index.vue'), 'utf8'),
    ])

    expect(starsSource).toMatch(/\.stars-bg\.is-paused\s+\.star-layer\s*\{\s*animation-play-state:\s*paused;\s*\}/)
    expect(starsSource).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{\s*\.star-layer\s*\{[\s\S]*animation:\s*none;[\s\S]*will-change:\s*auto;[\s\S]*\}\s*\}/,
    )
    expect(developerSource).toContain('<LazyStarsBg hydrate-on-visible />')
  })
})
