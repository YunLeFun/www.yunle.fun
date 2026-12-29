import { describe, expect, it } from 'vitest'
import { renderSitemap } from '../../server/utils/sitemap'
import { CURATED_PRODUCT_SLUGS } from '../../shared/config/products'

const site = 'https://www.yunle.fun'
const app = { marketShortName: 'cook', ownerLogin: 'YunLeFun', isPublic: true }

describe('public sitemap', () => {
  it('lists canonical /apps hub and curated flagships even without the remote catalog', () => {
    const xml = renderSitemap(`${site}/`, [])
    expect(xml).toContain(`<loc>${site}/</loc>`)
    expect(xml).toContain(`<loc>${site}/apps</loc>`)
    expect(xml).not.toContain(`<loc>${site}/products</loc>`)
    expect(xml).not.toContain(`<loc>${site}/explore</loc>`)
    for (const slug of CURATED_PRODUCT_SLUGS)
      expect(xml).toContain(`<loc>${site}/apps/${slug}</loc>`)
    expect(xml).not.toMatch(/\/(?:login|auth|profile|wallet|claim|signup)\b/)
  })

  it('lists distinct published official /apps links and omits delisted flagships', () => {
    const xml = renderSitemap(site, [
      app,
      app,
      { ...app, ownerLogin: 'other', isOfficial: true, marketShortName: 'todo' },
      { ...app, marketShortName: 'play' },
      { ...app, ownerLogin: 'other', marketShortName: 'third-party' },
      { ...app, isPublic: false, marketShortName: 'private' },
      { ...app, publicationStatus: 'delisted', marketShortName: 'gone' },
      { ...app, publicationStatus: 'delisted', marketShortName: 'life' },
      ...['new', 'download', '..', '../edit', 'x&y', '', undefined].map(marketShortName => ({ ...app, marketShortName })),
    ])
    expect(xml).toContain(`<loc>${site}/apps/cook</loc>`)
    expect(xml).toContain(`<loc>${site}/apps/todo</loc>`)
    expect(xml).toContain(`<loc>${site}/apps/play</loc>`)
    expect(xml).not.toContain(`<loc>${site}/apps/life</loc>`)
    expect(xml).not.toContain(`<loc>${site}/apps/third-party</loc>`)
    expect(xml).not.toContain(`<loc>${site}/apps/private</loc>`)
    expect(xml).not.toContain(`<loc>${site}/apps/gone</loc>`)
    expect(xml.match(/<loc>[^<]+\/apps\/cook<\/loc>/g)).toHaveLength(1)
  })

  it('omits flagships confirmed removed externally even when absent from public list', () => {
    const xml = renderSitemap(site, [app], { removedFlagships: ['yunmerch'] })
    expect(xml).toContain(`<loc>${site}/apps/cook</loc>`)
    expect(xml).not.toContain(`<loc>${site}/apps/yunmerch</loc>`)
  })
})
