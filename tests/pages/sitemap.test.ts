import { describe, expect, it } from 'vitest'
import { renderSitemap } from '../../server/utils/sitemap'

const site = 'https://www.yunle.fun'
const app = { marketShortName: 'cook', ownerLogin: 'YunLeFun', isPublic: true }

describe('public sitemap', () => {
  it('lists canonical public pages even without the catalog', () => {
    const xml = renderSitemap(`${site}/`, [])
    expect(xml).toContain(`<loc>${site}/</loc>`)
    expect(xml).toContain(`<loc>${site}/explore</loc>`)
    expect(xml).not.toMatch(/\/(?:login|auth|profile|wallet|claim|signup|apps)\b/)
  })

  it('only lists distinct published official market links', () => {
    const xml = renderSitemap(site, [
      app,
      app,
      { ...app, ownerLogin: 'other', isOfficial: true, marketShortName: 'todo' },
      { ...app, ownerLogin: 'other', marketShortName: 'third-party' },
      { ...app, isPublic: false, marketShortName: 'private' },
      { ...app, publicationStatus: 'delisted', marketShortName: 'gone' },
      ...['new', 'download', '..', '../edit', 'x&y', '', undefined].map(marketShortName => ({ ...app, marketShortName })),
    ])
    expect(xml.match(/<loc>[^<]+\/apps\/[^<]+<\/loc>/g)).toEqual([
      `<loc>${site}/apps/cook</loc>`,
      `<loc>${site}/apps/todo</loc>`,
    ])
  })
})
