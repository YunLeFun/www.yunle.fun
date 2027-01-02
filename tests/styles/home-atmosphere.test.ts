import { readFile } from 'node:fs/promises'
import { compileStyle, parse } from '@vue/compiler-sfc'
import { describe, expect, it } from 'vitest'

const CLOUD_KEYS = ['sky-top', 'sky-horizon', 'light', 'shade', 'deep', 'rail'] as const

function parseRuleVars(css: string, selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))
  expect(match, `Missing rule for ${selector}`).not.toBeNull()
  return Object.fromEntries(
    [...match![1]!.matchAll(/--cloud-([\w-]+):([^;]+);/g)].map(entry => [entry[1]!, entry[2]!.trim()]),
  )
}

describe('home atmosphere styles and cloud palette', () => {
  it('keeps the plane on its path after takeoff instead of snapping back to the static SVG transform', async () => {
    const source = await readFile(new URL('../../app/components/home/HomePaperPlane.vue', import.meta.url), 'utf8')
    const css = parse(source).descriptor.styles[0]!.content
    const plane = css.match(/\.home-flight__plane\s*\{([^}]*)\}/)?.[1]
    expect(plane).toContain('offset-path: url(#ylf-home-route)')
    expect(plane).toContain('offset-distance: 100%')
    expect(plane).toContain('transform: none')
    expect(plane).toContain('will-change: contents')
    expect(css.slice(css.indexOf('@keyframes home-takeoff'))).not.toContain('offset-path:')
  })

  it('keeps cross-component homepage bleed and transparent header selectors unscoped in main.css', async () => {
    const [mainCss, layoutSource, indexSource, headerSource] = await Promise.all([
      readFile(new URL('../../app/assets/css/main.css', import.meta.url), 'utf8'),
      readFile(new URL('../../app/layouts/default.vue', import.meta.url), 'utf8'),
      readFile(new URL('../../app/pages/index.vue', import.meta.url), 'utf8'),
      readFile(new URL('../../app/components/AppHeader.vue', import.meta.url), 'utf8'),
    ])

    expect(mainCss).toContain('header.ylf-header + main.site-main--home-bleed {')
    expect(mainCss).toContain('header.ylf-header + main.site-main--home-bleed .ylf-home-hero__inner {')
    expect(mainCss).toContain('header.ylf-header[data-surface=\'sky\']:has(+ main.site-main--home-bleed) {')
    expect(mainCss).toContain('rgb(12 28 58 / 68%)')
    expect(mainCss).toContain('.ylf-user-menu-trigger__chevron')
    expect(mainCss).toMatch(/\[data-slot='button'\]\[aria-label\]:is\([\s\S]*:hover[\s\S]*:focus-visible[\s\S]*\[aria-expanded='true'\][\s\S]*\.ylf-user-menu-trigger--open[\s\S]*\)\s*\{\s*background:\s*rgb\(12 28 58 \/ 36%\);\s*color:\s*#fff;/)
    expect(mainCss).toMatch(
      /\.ylf-home-hero\.is-paused\s+\.ylf-home-hero__scene\s+\*,\s*\.ylf-home-hero\.is-paused\s+\.ylf-home-hero__scene\s+\*::before,\s*\.ylf-home-hero\.is-paused\s+\.ylf-home-hero__scene\s+\*::after\s*\{\s*animation-play-state:\s*paused\s*!important;\s*\}/,
    )
    expect(indexSource).toContain('<LazyHomeHeroSky :hydrate-on-interaction=')
    expect(indexSource).toContain('<LazyHomeHeroBalloons :hydrate-on-interaction=')

    for (const [filename, source] of [
      ['default.vue', layoutSource],
      ['index.vue', indexSource],
      ['AppHeader.vue', headerSource],
    ] as const) {
      const { descriptor } = parse(source)
      for (const style of descriptor.styles) {
        const { code, errors } = compileStyle({
          source: style.content,
          filename,
          id: `data-v-${filename}`,
          scoped: style.scoped,
        })
        expect(errors).toEqual([])
        expect(code).not.toContain(':global(')
        expect(code).not.toMatch(/(?:^|[}\n])\s*header\s*\{/)
      }
    }
  })

  it('provides valid six-digit hex values for all cloud palettes and a distinct dark dawn palette', async () => {
    const cloudCss = await readFile(new URL('../../app/assets/css/cloud-scene.css', import.meta.url), 'utf8')
    const allVars = [...cloudCss.matchAll(/--cloud-[\w-]+:([^;]+);/g)]
    expect(allVars.length).toBeGreaterThan(0)
    for (const [, value] of allVars)
      expect(value!.trim()).toMatch(/^#[0-9a-f]{6}$/i)

    const darkDay = parseRuleVars(cloudCss, ':root.dark')
    const darkDawn = parseRuleVars(cloudCss, ':root.dark[data-sky-phase=\'dawn\']')

    for (const key of CLOUD_KEYS) {
      expect(darkDawn[key]).toMatch(/^#[0-9a-f]{6}$/i)
      expect(darkDawn[key]).not.toBe(darkDay[key])
    }
  })
})
