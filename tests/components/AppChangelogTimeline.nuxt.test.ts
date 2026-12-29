// @vitest-environment nuxt
import type { AppChangelogEntry } from '../../shared/utils/app-changelog'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import AppChangelogVersion from '../../app/components/AppChangelogVersion.vue'
import AppChangelogTimeline from '../../app/components/apps/AppChangelogTimeline.vue'

function release(id: string, changes: Partial<AppChangelogEntry> = {}): AppChangelogEntry {
  return {
    id,
    tag: id,
    title: id,
    date: '2026-12-29T08:00:00Z',
    url: `https://github.com/YunYouJun/saier/releases/tag/${id}`,
    platforms: ['macos'],
    bullets: [`内容 ${id}`],
    source: 'releases-atom',
    ...changes,
  }
}

function mountTimeline(entries: AppChangelogEntry[]) {
  return mountSuspended(AppChangelogTimeline, { props: { entries, showLatest: true } })
}

describe('app release timeline', () => {
  it('lets readers toggle individual notes and all visible notes, retaining choices across refreshes', async () => {
    const entries = [release('v3'), release('v2'), release('v1', { platforms: ['windows'] })]
    const wrapper = await mountTimeline(entries)
    const toggles = () => wrapper.findAll('h2 button')
    const states = () => toggles().map(button => button.attributes('aria-expanded'))
    expect(states()).toEqual(['true', 'false', 'false'])
    expect(wrapper.findAll('[data-latest]')).toHaveLength(1)
    for (const button of toggles()) {
      const content = button.element.closest('article')!.querySelector('.ylf-prose')!
      expect(button.attributes('aria-controls')).toBe(content.id)
      expect(button.find('a').exists()).toBe(false)
    }
    await toggles()[0]!.trigger('click')
    await toggles()[1]!.trigger('click')
    expect(states()).toEqual(['false', 'true', 'false'])
    await wrapper.setProps({ entries: entries.map(entry => ({ ...entry })), showLatest: false })
    expect(wrapper.find('[data-latest]').exists()).toBe(false)
    expect(states()).toEqual(['false', 'true', 'false'])

    const button = (label: string) => wrapper.findAll('button').find(item => item.text().includes(label))!
    await button('macOS').trigger('click')
    expect(states()).toEqual(['false', 'true'])
    await button('全部展开').trigger('click')
    expect(states()).toEqual(['true', 'true'])
    await button('全部收起').trigger('click')
    expect(states()).toEqual(['false', 'false'])
    await button('Windows').trigger('click')
    expect(states()).toEqual(['true'])
    expect(wrapper.text()).not.toContain('全部收起')
    await wrapper.setProps({ entries: [release('v2')] })
    expect(wrapper.get('h2').text()).toContain('v2')
    expect(wrapper.get('h2 button').attributes('aria-expanded')).toBe('false')
  })

  it('keeps installation-only details closed and provides no empty toggle for a bare release', async () => {
    const wrapper = await mountTimeline([
      release('merch-v1', { installationOnly: true }),
      release('merch-v0', { bullets: [] }),
    ])
    const cards = wrapper.findAll('article')
    expect(cards[0]!.get('h2 button').text()).toContain('安装说明')
    expect(cards[0]!.get('h2 button').attributes('aria-expanded')).toBe('false')
    expect(cards[1]!.find('button').exists()).toBe(false)
    expect(cards[1]!.find('.ylf-prose').exists()).toBe(false)
    expect(cards[1]!.get('a').attributes('href')).toContain('/tag/merch-v0')
    expect(wrapper.text()).not.toContain('暂无摘要')
    expect(wrapper.find('[role="group"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('全部展开')
  })

  it('does not label upcoming changes as the latest release', async () => {
    const wrapper = await mountTimeline([
      release('待发布', { date: null, tag: null, upcoming: true, source: 'changelog-md' }),
      release('v1'),
    ])
    expect(wrapper.get('[data-latest] h2').text()).toContain('v1')
    expect(wrapper.find('time[datetime="待发布"]').exists()).toBe(false)
  })

  it('keeps the editorial changelog open without adding controls', async () => {
    const wrapper = await mountSuspended(AppChangelogVersion, {
      props: { title: '官网更新', latest: true },
      slots: { body: () => '正文' },
    })
    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.get('.ylf-prose').text()).toBe('正文')
    expect(wrapper.get('.ylf-prose').attributes('style')).not.toBe('display: none;')
  })
})
