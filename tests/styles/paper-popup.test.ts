// @vitest-environment happy-dom
import type { DirectiveBinding } from 'vue'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

function makeBinding(value: number | undefined, modifiers: Record<string, boolean> = {}) {
  return {
    value,
    oldValue: undefined,
    arg: undefined,
    modifiers,
    instance: null,
    dir: {},
  } as unknown as DirectiveBinding<number | undefined>
}

describe('paper-craft pop-up book fold tokens and classes', () => {
  it('defines pop-up motion and crease tokens for light, dark, and reduced-motion', async () => {
    const tokensCss = await readFile(resolve(process.cwd(), 'app/assets/css/atmosphere-tokens.css'), 'utf8')

    expect(tokensCss).toContain('--ylf-paper-crease:')
    expect(tokensCss).toContain('--ylf-paper-card-shadow-active:')
    expect(tokensCss).toContain('--ylf-paper-panel-shadow:')
    expect(tokensCss).toContain('--ylf-paper-ui-rim:')
    expect(tokensCss).toContain('--ylf-popup-perspective:')
    expect(tokensCss).toContain('--ylf-popup-angle: -34deg;')
    expect(tokensCss).toContain('--ylf-popup-ease:')
    expect(tokensCss).toContain('--ylf-popup-duration:')
    expect(tokensCss).toContain('--ylf-popup-angle: 0deg;')
    expect(tokensCss).toContain('--ylf-popup-duration: 0ms;')

    const activeMatches = tokensCss.match(/--ylf-paper-card-shadow-active:/g) ?? []
    expect(activeMatches.length).toBeGreaterThanOrEqual(2)
    const panelMatches = tokensCss.match(/--ylf-paper-panel-shadow:/g) ?? []
    expect(panelMatches.length).toBeGreaterThanOrEqual(2)
    const uiRimMatches = tokensCss.match(/--ylf-paper-ui-rim:/g) ?? []
    expect(uiRimMatches.length).toBeGreaterThanOrEqual(2)

    const supportsIdx = tokensCss.indexOf('@supports (animation-timing-function: linear(0, 1))')
    const reducedIdx = tokensCss.indexOf('@media (prefers-reduced-motion: reduce)')
    expect(supportsIdx).toBeGreaterThan(-1)
    expect(reducedIdx).toBeGreaterThan(supportsIdx)
    expect(tokensCss.slice(supportsIdx, reducedIdx)).toContain('linear(')
  })

  it('applies cut-paper grain and restrained ui rim without backdrop-filter in HomeJourneyArt', async () => {
    const journeyArt = await readFile(resolve(process.cwd(), 'app/components/home/HomeJourneyArt.vue'), 'utf8')

    expect(journeyArt).toContain('var(--ylf-paper-grain)')
    expect(journeyArt).toContain('var(--ylf-paper-ui-rim)')
    expect(journeyArt).not.toContain('backdrop-filter')
  })

  it('keeps :active press rules after :hover and reserves --ylf-popup-ease for entrance keyframes', async () => {
    const [balloons, journey, appCard, discoveryCard] = await Promise.all([
      readFile(resolve(process.cwd(), 'app/components/home/HomeHeroBalloons.vue'), 'utf8'),
      readFile(resolve(process.cwd(), 'app/components/home/HomeJourney.vue'), 'utf8'),
      readFile(resolve(process.cwd(), 'app/components/home/HomeAppCard.vue'), 'utf8'),
      readFile(resolve(process.cwd(), 'app/components/apps/AppDiscoveryCard.vue'), 'utf8'),
    ])

    expect(balloons.indexOf('.home-hero-balloons__link:active')).toBeGreaterThan(
      balloons.indexOf('.home-hero-balloons__link:hover'),
    )

    expect(journey).not.toContain('.home-journey__steps li:active')
    expect(journey.indexOf('.home-journey__steps li:has(a:active)')).toBeGreaterThan(
      journey.indexOf('.home-journey__steps li:hover'),
    )

    for (const source of [journey, appCard, discoveryCard]) {
      const transitions = source.match(/transition:[\s\S]*?;/g) ?? []
      for (const block of transitions)
        expect(block).not.toContain('var(--ylf-popup-ease)')
    }
  })

  it('keeps pop-up reveal keyframes non-sticky and disabled under reduced-motion', async () => {
    const mainCss = await readFile(resolve(process.cwd(), 'app/assets/css/main.css'), 'utf8')

    expect(mainCss).toContain('.ylf-reveal.ylf-reveal--popup:not(.ylf-reveal--in)')
    expect(mainCss).toContain('.ylf-reveal.ylf-reveal--popup.ylf-reveal--in')
    expect(mainCss).toContain('@keyframes ylf-paper-popup-in')
    expect(mainCss).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*\.ylf-reveal\.ylf-reveal--popup\.ylf-reveal--in/)
  })

  it('uses standalone rotate: x in CloudJourneySky pop-up keyframes to avoid clashing with drift transform', async () => {
    const cloudSky = await readFile(resolve(process.cwd(), 'app/components/clouds/CloudJourneySky.vue'), 'utf8')
    const popupKeyframes = cloudSky.match(/@keyframes cloud-paper-popup\s*\{[\s\S]*?\n\}/)?.[0]

    expect(popupKeyframes).toBeDefined()
    expect(popupKeyframes).toContain('rotate: x -48deg;')
    expect(popupKeyframes).toContain('rotate: x 0deg;')
    expect(popupKeyframes).not.toContain('transform:')
  })
})

describe('v-reveal.popup directive', () => {
  let observeMock: ReturnType<typeof vi.fn>
  let unobserveMock: ReturnType<typeof vi.fn>
  let observerCallback: IntersectionObserverCallback | null = null
  let rafCallback: FrameRequestCallback | null = null
  let reducedMotion = false

  beforeEach(() => {
    vi.resetModules()
    reducedMotion = false
    observerCallback = null
    rafCallback = null
    observeMock = vi.fn()
    unobserveMock = vi.fn()

    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reducedMotion : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })))

    vi.stubGlobal('requestAnimationFrame', vi.fn((cb: FrameRequestCallback) => {
      rafCallback = cb
      return 1
    }))

    class MockIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        observerCallback = cb
      }

      observe = observeMock
      unobserve = unobserveMock
      disconnect = vi.fn()
      takeRecords = vi.fn(() => [])
      root = null
      rootMargin = ''
      thresholds = []
    }

    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)
  })

  afterEach(() => {
    document.body.innerHTML = ''
    vi.unstubAllGlobals()
  })

  it('adds ylf-reveal and ylf-reveal--popup when v-reveal.popup mounts below viewport', async () => {
    const { vReveal } = await import('../../app/composables/useReveal')
    const el = document.createElement('div')
    el.getBoundingClientRect = () => ({ top: window.innerHeight + 120 } as DOMRect)
    document.body.appendChild(el)

    vReveal.mounted!(el, makeBinding(130, { popup: true }), null as never, null as never)
    expect(rafCallback).not.toBeNull()
    rafCallback!(0)

    expect(el.classList.contains('ylf-reveal')).toBe(true)
    expect(el.classList.contains('ylf-reveal--popup')).toBe(true)
    expect(el.style.getPropertyValue('--reveal-delay')).toBe('130ms')
    expect(observeMock).toHaveBeenCalledWith(el)

    observerCallback!([{ target: el, isIntersecting: true } as unknown as IntersectionObserverEntry], {} as IntersectionObserver)
    expect(el.classList.contains('ylf-reveal--in')).toBe(true)
    expect(unobserveMock).toHaveBeenCalledWith(el)
  })

  it('omits ylf-reveal--popup for plain v-reveal without popup modifier', async () => {
    const { vReveal } = await import('../../app/composables/useReveal')
    const el = document.createElement('div')
    el.getBoundingClientRect = () => ({ top: window.innerHeight + 120 } as DOMRect)
    document.body.appendChild(el)

    vReveal.mounted!(el, makeBinding(60), null as never, null as never)
    rafCallback!(0)

    expect(el.classList.contains('ylf-reveal')).toBe(true)
    expect(el.classList.contains('ylf-reveal--popup')).toBe(false)
    expect(el.style.getPropertyValue('--reveal-delay')).toBe('60ms')
  })

  it('skips reveal classes under prefers-reduced-motion: reduce', async () => {
    reducedMotion = true
    const { vReveal } = await import('../../app/composables/useReveal')
    const el = document.createElement('div')
    el.getBoundingClientRect = () => ({ top: window.innerHeight + 120 } as DOMRect)
    document.body.appendChild(el)

    vReveal.mounted!(el, makeBinding(130, { popup: true }), null as never, null as never)
    expect(el.classList.contains('ylf-reveal')).toBe(false)
    expect(el.classList.contains('ylf-reveal--popup')).toBe(false)
    expect(observeMock).not.toHaveBeenCalled()
  })
})
