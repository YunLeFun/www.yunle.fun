import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { describe, expect, it } from 'vitest'

describe('shared Liquid Glass and high-contrast ink tokens', () => {
  it('defines paired light and dark Liquid Glass and ink tokens in design-tokens.css', async () => {
    const tokensCss = await readFile(resolve(process.cwd(), 'app/assets/css/design-tokens.css'), 'utf8')

    for (const token of [
      '--ylf-liquid-drawer-shadow:',
      '--ylf-liquid-tile-sheen:',
      '--ylf-liquid-tile-rim:',
      '--ylf-liquid-pill-rim:',
      '--ylf-liquid-control-bg:',
      '--ylf-liquid-control-bg-hover:',
      '--ylf-liquid-control-border:',
      '--ylf-liquid-control-shadow:',
      '--ylf-ink-bg:',
      '--ylf-ink-bg-hover:',
      '--ylf-ink-fg:',
      '--ylf-ink-shadow:',
      '--ylf-ink-chip-shadow:',
    ]) {
      const matches = tokensCss.match(new RegExp(token, 'g')) ?? []
      expect(matches.length, `Expected both light and dark definitions for ${token}`).toBeGreaterThanOrEqual(2)
    }
  })

  it('defines reusable surface, tile, pill, control, and card-sheen rules in main.css', async () => {
    const mainCss = await readFile(resolve(process.cwd(), 'app/assets/css/main.css'), 'utf8')

    const surfaceRule = mainCss.match(/\.ylf-liquid-surface\s*\{([^}]*)\}/)?.[1]
    expect(surfaceRule).toBeDefined()
    expect(surfaceRule).toContain('border-color: var(--ylf-liquid-border);')
    expect(surfaceRule).not.toMatch(/border:\s*1px/)

    expect(mainCss).toContain('.ylf-liquid-surface--strong')
    expect(mainCss).toContain('.ylf-liquid-tile')
    expect(mainCss).toContain('.ylf-liquid-pill')
    expect(mainCss).toContain('.ylf-liquid-control')
    expect(mainCss).toContain('.ylf-ink-control')
    expect(mainCss).toContain('@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))')

    const cardRule = mainCss.match(/\.ylf-card\s*\{([^}]*)\}/)?.[1]
    expect(cardRule).toBeDefined()
    expect(cardRule).toContain('background-image: var(--ylf-liquid-card-sheen);')
    expect(cardRule).not.toContain('backdrop-filter')
  })

  it('keeps the standard backdrop filter last for production CSS minification', async () => {
    const css = await readFile(resolve(process.cwd(), 'app/assets/css/main.css'), 'utf8')
    const surface = css.match(/\.ylf-liquid-surface\s*\{([^}]*)\}/)?.[1]
    expect(surface).toMatch(/-webkit-backdrop-filter: var\(--ylf-liquid-blur\);\s+backdrop-filter: var\(--ylf-liquid-blur\);/)
  })

  it('routes shared overlay contracts through ylf-liquid-surface and avoids hardcoded ink hex values', async () => {
    const [surfaceTs, drawerVue, authButtonsVue, toolbarVue] = await Promise.all([
      readFile(resolve(process.cwd(), 'app/components/ui/surface.ts'), 'utf8'),
      readFile(resolve(process.cwd(), 'app/components/AppHeaderDrawer.vue'), 'utf8'),
      readFile(resolve(process.cwd(), 'app/components/AuthActionButtons.vue'), 'utf8'),
      readFile(resolve(process.cwd(), 'app/components/apps/AppDiscoveryToolbar.vue'), 'utf8'),
    ])

    expect(surfaceTs).toContain('ylf-liquid-surface ylf-liquid-surface--strong')
    expect(surfaceTs).toContain('ylf-liquid-surface text-popover-foreground')
    expect(surfaceTs).toContain('export const liquidTile')
    expect(surfaceTs).toContain('export const liquidPill')

    for (const source of [drawerVue, authButtonsVue, toolbarVue]) {
      expect(source).not.toContain('#0a0a0a')
      expect(source).not.toContain('#e5e5e5')
    }
  })

  it('orders system Latin fonts ahead of CJK fallbacks in design-tokens.css', async () => {
    const tokensCss = await readFile(resolve(process.cwd(), 'app/assets/css/design-tokens.css'), 'utf8')

    for (const token of ['--ylf-font-body', '--ylf-font-heading', '--ylf-font-ui']) {
      const value = tokensCss.match(new RegExp(`${token}:\\s*([^;]+);`))?.[1]
      expect(value, `Missing ${token} in design-tokens.css`).toBeDefined()
      const appleIdx = value!.indexOf('-apple-system')
      const segoeIdx = value!.indexOf('\'Segoe UI\'')
      const robotoIdx = value!.indexOf('Roboto')
      const pingFangIdx = value!.indexOf('\'PingFang SC\'')
      const yaHeiIdx = value!.indexOf('\'Microsoft YaHei\'')
      const systemUiIdx = value!.indexOf('system-ui')

      expect(appleIdx).toBeGreaterThanOrEqual(0)
      expect(segoeIdx).toBeGreaterThan(appleIdx)
      expect(robotoIdx).toBeGreaterThan(segoeIdx)
      expect(pingFangIdx).toBeGreaterThan(robotoIdx)
      expect(yaHeiIdx).toBeGreaterThan(pingFangIdx)
      expect(systemUiIdx).toBeGreaterThan(segoeIdx)
    }
  })
})
