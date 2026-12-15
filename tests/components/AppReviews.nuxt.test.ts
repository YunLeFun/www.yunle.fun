// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AppReviews from '../../app/components/apps/AppReviews.vue'

const h = vi.hoisted(() => ({ api: vi.fn(), signedIn: false }))
mockNuxtImport('useMarket', () => () => h.api)
mockNuxtImport('useTcbAuth', () => () => ({ user: ref(h.signedIn ? { id: 'viewer' } : null) }))

async function mountReviews() {
  const wrapper = await mountSuspended(AppReviews, { props: { appKey: 'todo' } })
  await flushPromises()
  return wrapper
}

describe('app review interactions', () => {
  beforeEach(() => {
    h.signedIn = false
    h.api.mockReset().mockResolvedValue({ data: { reviews: [], myReview: null } })
  })

  it('offers one sign-in action in the empty state', async () => {
    const wrapper = await mountReviews()
    expect(wrapper.text()).toContain('还没有公开评价')
    expect(wrapper.findAll('a[href^="/login"]')).toHaveLength(1)
    expect(wrapper.find('textarea').exists()).toBe(false)
  })

  it('renders public stars with an accessible rating and no empty state', async () => {
    h.api.mockResolvedValueOnce({ data: { reviews: [{ _id: '1', authorName: '小云', rating: 4, content: '提醒很方便' }], myReview: null } })
    const wrapper = await mountReviews()
    expect(wrapper.get('article').text()).toContain('提醒很方便')
    expect(wrapper.get('[role="img"][aria-label="4 星"]').findAll('svg')).toHaveLength(5)
    expect(wrapper.text()).not.toContain('还没有公开评价')
  })

  it('previews stars without overwriting the chosen rating and submits trimmed content', async () => {
    h.signedIn = true
    const wrapper = await mountReviews()
    const form = wrapper.get('form')
    await form.get('input[value="3"]').setValue()
    const star = form.findAll('label')[0]!
    await star.trigger('mouseenter')
    expect(form.text()).toContain('很不满意')
    await form.get('fieldset > div').trigger('mouseleave')
    expect(form.text()).toContain('一般')
    await form.get('textarea').setValue('  好用  ')
    expect(form.text()).toContain('2 / 1000')
    await form.trigger('submit')
    await flushPromises()
    expect(h.api).toHaveBeenCalledWith('reviews', { body: { appKey: 'todo', content: '好用', rating: 3 } })
  })
})
