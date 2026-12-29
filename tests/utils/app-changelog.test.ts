import { describe, expect, it } from 'vitest'
import { CURATED_APP_LANDING_SLUGS, getAppLandingConfig } from '../../app/config/app-landings'
import {
  APP_CHANGELOG_SOURCES,
  decodeHtmlEntities,
  mergeChangelogEntries,
  parseChangelogMarkdownUpcoming,
  parseGitHubReleasesAtom,
} from '../../shared/utils/app-changelog'

describe('app-changelog utilities', () => {
  it('keeps every configured changelog source aligned with curated product metadata', () => {
    for (const [slug, source] of Object.entries(APP_CHANGELOG_SOURCES)) {
      expect(CURATED_APP_LANDING_SLUGS).toContain(slug)
      const landing = getAppLandingConfig(slug)
      expect(landing).not.toBeNull()
      expect(source.githubRepo).toBe(landing!.fallbackRecord.githubRepo)
      expect(source.githubReleasesUrl).toBe(landing!.clients?.githubReleasesUrl)
    }
    // 云言未独立发布，云生的发布源未公开。
    expect(APP_CHANGELOG_SOURCES.yunyan).toBeUndefined()
    expect(APP_CHANGELOG_SOURCES.life).toBeUndefined()
  })

  it('isolates products sharing the Saier release feed before applying the entry limit', () => {
    const atom = ['merch-v0.2.1', 'merch-macos-v0.1.1', 'studio-v0.5.5', 'merch-windows-v0.1.1']
      .map(tag => `<entry><link href="https://github.com/YunYouJun/saier/releases/tag/${tag}"/></entry>`)
      .join('')
    const studio = parseGitHubReleasesAtom(atom, { ...APP_CHANGELOG_SOURCES.saier!, limit: 1 })
    expect(studio.map(entry => entry.tag)).toEqual(['studio-v0.5.5'])
    const merch = parseGitHubReleasesAtom(atom, APP_CHANGELOG_SOURCES.yunmerch!)
    expect(merch.map(entry => entry.tag)).toEqual(['merch-v0.2.1', 'merch-macos-v0.1.1', 'merch-windows-v0.1.1'])
  })

  it('separates install instructions from real changes and skips version-only or empty bodies', () => {
    const downloads = `<h3>YunMerch Native Desktop Downloads</h3>
      <ul><li>Official Homepage: https://www.yunle.fun/apps/yunmerch</li>
      <li>macOS (arm64): installer.dmg</li><li>Windows (x86_64): app.zip</li></ul>
      <h3>First-Launch Notes</h3><ul><li>Keep the runtime files together.</li></ul>`
    const atom = [
      downloads,
      '<p>YunMerch v0.2.1</p>',
      '',
      '<ul><li>SHA256SUMS.txt</li></ul>',
      `${downloads}<h3>更新内容</h3><ul><li>改进裁切预览</li></ul>`,
      `<p>YunMerch v0.2.5</p>${downloads}`,
      '<p><a href="/checksums">SHA256SUMS.txt</a></p>',
    ].map((body, i) => `<entry><link href="https://github.com/YunYouJun/saier/releases/tag/merch-v0.2.${i}"/><content>${body}</content></entry>`).join('')
    const results = parseGitHubReleasesAtom(atom, APP_CHANGELOG_SOURCES.yunmerch!)
    expect(results).toHaveLength(7)
    expect(results[0]).toMatchObject({
      installationOnly: true,
      platforms: ['macos', 'windows'],
      bullets: ['macOS (arm64): installer.dmg', 'Windows (x86_64): app.zip', 'Keep the runtime files together.'],
    })
    expect(results.slice(1, 4).every(entry => !entry.bullets.length)).toBe(true)
    expect(results[4]?.bullets).toEqual(['改进裁切预览'])
    expect(results[4]?.installationOnly).toBeUndefined()
    expect(results[5]).toMatchObject({ installationOnly: true, bullets: results[0]!.bullets })
    expect(results[6]?.bullets).toEqual([])
  })

  it('extracts categorized user notes without duplicated translations, installers or spurious iOS badges', () => {
    const body = `<h3>更新内容</h3>
      <h4>✨ 新功能</h4><ul><li>导出 PDF</li><li>导出 PDF</li></ul>
      <h4>⚡ 体验优化</h4><ul><li>缩放更流畅</li></ul>
      <h4>🐛 问题修复</h4><ul><li>修复闪退</li><li>缩放更流畅</li></ul>
      <h3>English highlights</h3><ul><li>PDF support</li></ul>
      <h3>Saier Studio Downloads</h3><ul><li>macOS Flagship Native (Apple Silicon arm64): a.dmg</li><li>Windows (x64): a.zip</li></ul>
      <h3>First-Launch Notes</h3><ul><li>Instructions</li></ul>`
    const atom = `<entry><link href="https://github.com/YunYouJun/saier/releases/tag/studio-v1"/><content>${body.replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</content></entry>`
    expect(parseGitHubReleasesAtom(atom, APP_CHANGELOG_SOURCES.saier!)[0]).toMatchObject({
      platforms: ['macos', 'windows'],
      bullets: ['导出 PDF', '缩放更流畅', '修复闪退'],
      groups: [{ category: 'feature', start: 0 }, { category: 'improvement', start: 1 }, { category: 'fix', start: 2 }],
    })
  })

  it('links upcoming YunBox entries to its documented changelog path', () => {
    const [entry] = parseChangelogMarkdownUpcoming('## 未发布\n\n- 改进推送检查', APP_CHANGELOG_SOURCES.yunbox!)
    expect(entry?.url).toBe('https://github.com/YunLeFun/yunbox/blob/main/docs/changelog.md')
  })

  it('decodes HTML entities with &amp; last', () => {
    expect(decodeHtmlEntities('&lt;code&gt;A &amp; B&lt;/code&gt; &quot;ok&quot; &#39;hi&#39; &#x2192;')).toBe('<code>A & B</code> "ok" \'hi\' →')
  })

  it('parses GitHub releases.atom, omits asset boilerplate, skips commit stubs, and sanitizes URLs', () => {
    const atom = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>tag:github.com,2008:Repository/1478780897/windows-v0.3.6</id>
    <updated>2026-12-24T04:46:17Z</updated>
    <link rel="alternate" type="text/html" href="https://github.com/YunLeFun/todo/releases/tag/windows-v0.3.6"/>
    <title>云待办 Windows windows-v0.3.6</title>
    <content type="html">
&lt;h3&gt;更新内容&lt;/h3&gt;
&lt;ul&gt;
&lt;li&gt;对齐五端共享复制投影 &amp;amp; 修复吞错&lt;/li&gt;
&lt;li&gt;新增顶层 &lt;code&gt;createdAt&lt;/code&gt; 与时间戳修复&lt;/li&gt;
&lt;/ul&gt;
&lt;ul&gt;
&lt;li&gt;&lt;a href=&quot;https://www.yunle.fun/apps/todo&quot;&gt;统一下载入口&lt;/a&gt; · SHA256SUMS-windows.txt&lt;/li&gt;
&lt;li&gt;ZIP 版程序无 Authenticode 签名&lt;/li&gt;
&lt;/ul&gt;
    </content>
  </entry>
  <entry>
    <id>tag:github.com,2008:Repository/1478780897/web-v0.1.7</id>
    <updated>2026-12-24T04:37:45Z</updated>
    <link rel="alternate" type="text/html" href="https://github.com/YunLeFun/todo/releases/tag/web-v0.1.7"/>
    <title>web-v0.1.7</title>
    <content type="html">&lt;p&gt;fix(apple): 拆分任务列表视图修饰链以消除超时&lt;/p&gt;</content>
  </entry>
  <entry>
    <id>tag:github.com,2008:Repository/1478780897/v0.1.8</id>
    <updated>2026-12-24T04:48:58Z</updated>
    <link rel="alternate" type="text/html" href="https://evil.example/fake"/>
    <title>云待办 v0.1.8</title>
    <content type="html">&lt;h3&gt;更新内容&lt;/h3&gt;&lt;ul&gt;&lt;li&gt;修复 &quot;微软重导&quot; 时间补齐&lt;/li&gt;&lt;/ul&gt;</content>
  </entry>
</feed>`

    const entries = parseGitHubReleasesAtom(atom, { githubRepo: 'YunLeFun/todo' })
    expect(entries).toHaveLength(2)

    expect(entries[0]).toMatchObject({
      tag: 'windows-v0.3.6',
      title: '云待办 Windows windows-v0.3.6',
      platforms: ['windows'],
      url: 'https://github.com/YunLeFun/todo/releases/tag/windows-v0.3.6',
      bullets: [
        '对齐五端共享复制投影 & 修复吞错',
        '新增顶层 createdAt 与时间戳修复',
      ],
      source: 'releases-atom',
    })

    expect(entries[1]).toMatchObject({
      tag: 'v0.1.8',
      platforms: ['android'],
      url: 'https://github.com/YunLeFun/todo/releases',
      bullets: ['修复 "微软重导" 时间补齐'],
      source: 'releases-atom',
    })
  })

  it('parses unreleased sections from CHANGELOG.md and merges upcoming first', () => {
    const markdown = [
      '# 更新日志',
      '',
      '<!-- [Android] / [iOS] / [macOS] -->',
      '',
      '## 未发布 · iOS 1.0 (27) 与 macOS 1.0 (7)',
      '',
      '- 支持跨设备打开云草稿',
      '- 优化列表编译稳定性',
      '',
      '## Android v0.1.8 (2026-12-24)',
      '',
      '- 已发布条目不应出现在 upcoming',
    ].join('\n')

    const upcoming = parseChangelogMarkdownUpcoming(markdown, { githubRepo: 'YunLeFun/todo' })
    expect(upcoming).toHaveLength(1)
    expect(upcoming[0]).toMatchObject({
      title: '未发布 · iOS 1.0 (27) 与 macOS 1.0 (7)',
      date: null,
      upcoming: true,
      platforms: ['ios', 'macos'],
      url: 'https://github.com/YunLeFun/todo/blob/main/CHANGELOG.md',
      bullets: ['支持跨设备打开云草稿', '优化列表编译稳定性'],
      source: 'changelog-md',
    })

    const merged = mergeChangelogEntries(upcoming, [
      {
        id: 'old',
        tag: 'v0.1.7',
        title: 'v0.1.7',
        date: '2026-12-20T00:00:00.000Z',
        url: 'https://github.com/YunLeFun/todo/releases/tag/v0.1.7',
        platforms: ['android'],
        bullets: ['旧'],
        source: 'releases-atom',
      },
      {
        id: 'new',
        tag: 'v0.1.8',
        title: 'v0.1.8',
        date: '2026-12-24T00:00:00.000Z',
        url: 'https://github.com/YunLeFun/todo/releases/tag/v0.1.8',
        platforms: ['android'],
        bullets: ['新'],
        source: 'releases-atom',
      },
    ])
    expect(merged.map(item => item.id)).toEqual([
      'YunLeFun/todo:upcoming:未发布 · iOS 1.0 (27) 与 macOS 1.0 (7)',
      'new',
      'old',
    ])
  })
})
