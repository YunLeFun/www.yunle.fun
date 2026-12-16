import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { inlineHomeStyles } from '../../scripts/lib/inline-home-styles'

it('inlines the home styles in cascade order without changing other links or relative asset targets', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'home-css-'))
  try {
    await mkdir(join(dir, '_nuxt'))
    const entry = '<link rel="stylesheet" href="/_nuxt/entry.abc.css" crossorigin>'
    const kit = '<link rel="stylesheet" href="/_nuxt/yunlefun-kit.123.css" crossorigin>'
    const lazy = '<link rel="stylesheet" href="/_nuxt/pages.def.css" disabled>'
    const html = entry + kit + lazy
    expect(await inlineHomeStyles(html, dir)).toBe(html)
    await writeFile(join(dir, '_nuxt/entry.abc.css'), 'a{background:url(../textures/bg.png)}')
    await writeFile(join(dir, '_nuxt/yunlefun-kit.123.css'), 'b{color:red}')
    const result = await inlineHomeStyles(html, dir)
    expect(result).toContain('<style>a{background:url(/textures/bg.png)}</style>')
    expect(result.indexOf('background')).toBeLessThan(result.indexOf('color:red'))
    expect(result).toContain(lazy)
    expect(result).not.toContain(entry)
    expect(result).not.toContain(kit)
  }
  finally {
    await rm(dir, { recursive: true, force: true })
  }
})
