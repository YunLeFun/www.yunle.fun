import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'

function source(path: string) {
  return readFile(new URL(`../../${path}`, import.meta.url), 'utf8')
}

// 按需模块只能通过 `await import()` 加载，避免进入每个匿名访客的首屏 JS。
describe('client bundle boundaries', () => {
  it('keeps the acquisition client out of the entry chunk', async () => {
    const plugin = await source('app/plugins/acquisition.client.ts')

    expect(plugin).not.toMatch(/^import .* from ['"]~\/composables\/(?:useYunleAuthClient|auth\/useAcquisition)['"]/m)
    expect(plugin).toContain('import(\'~/composables/useYunleAuthClient\')')
    expect(plugin).toContain('import(\'~/composables/auth/useAcquisition\')')
  })

  it('lets the public app atlas render without heavy app catalog state', async () => {
    const page = await source('app/pages/apps/index.vue')

    expect(page).not.toMatch(/^import .* from ['"]~\/composables\/auth\//m)
    expect(page).not.toContain('useApps()')
    expect(page).not.toContain('~/composables/auth/')
    expect(page).not.toContain('checkAuthStatus')
  })

  it('loads the Markdown parser and raw sources only when a payload is missing', async () => {
    const content = await source('app/utils/content.ts')

    expect(content).not.toMatch(/^import \{[^}]*\} from ['"]@nuxtjs\/mdc\/runtime['"]/m)
    expect(content).toContain('import(\'@nuxtjs/mdc/runtime\')')
    expect(content).not.toContain('eager: true')
  })
})
