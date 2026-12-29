// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useDesktopDevices } from '../../app/composables/useDesktopDevices'
import LinkPage from '../../app/pages/link.vue'

const { getSession, route } = vi.hoisted(() => ({
  route: { query: {} as { code?: string | string[] } },
  getSession: vi.fn(),
}))
mockNuxtImport('useRoute', () => () => route)
mockNuxtImport('useYunleAuthClient', () => () => ({ getSession }))
mockNuxtImport('useTcbAuth', () => () => ({ user: ref({ id: 'user-1', nickname: '云游君' }) }))

const userCode = 'ABCD-1234'
const device = { appId: 'yunle', deviceId: 'd1', deviceName: 'Laptop', createdAt: 1, lastSeenAt: 2 }
const consent = {
  displayName: '云乐坊',
  clientId: 'desktop-test',
  scope: ['membership:read', 'ai:usage', 'other:read'],
  deviceName: device.deviceName,
}

function httpResponse(body: unknown, status = 200) {
  return Object.assign(Response.json(body, { status }), { _data: body })
}

function mountPage() {
  // 原生 submit 按钮只有在表单挂进文档后才会触发提交。
  return mountSuspended(LinkPage, { attachTo: document.body })
}

async function mountLink() {
  const page = await mountPage()
  await page.get('input').setValue(userCode)
  await page.get('button').trigger('click')
  await flushPromises()
  return page
}

beforeEach(() => {
  getSession.mockReset()
  route.query = {}
})
enableAutoUnmount(afterEach)
afterEach(() => vi.restoreAllMocks())

describe('desktop-auth via Bearer', () => {
  function setupTransport(...results: unknown[]) {
    const http = vi.spyOn($fetch, 'raw').mockRejectedValue(new Error('Unexpected HTTP request'))
    getSession.mockResolvedValue({ data: { session: { access_token: ' token ' } } })
    for (const result of results)
      http.mockResolvedValueOnce(httpResponse(result))
    return (...payloads: Record<string, unknown>[]) => {
      expect(http.mock.calls).toEqual(payloads.map(body => ['https://api.yunle.fun/desktop-auth', expect.objectContaining({
        method: 'POST',
        headers: { 'content-type': 'application/json', 'authorization': 'Bearer token' },
        body,
      })]))
    }
  }

  it('requires one complete code and describes it without granting access', async () => {
    const checkRequests = setupTransport(consent)
    const page = await mountPage()
    expect(page.get('.auth-pass__flight').attributes('aria-hidden')).toBe('true')
    const input = page.get('input')
    expect(page.get('label').attributes('for')).toBe(input.attributes('id'))
    expect(page.get('.auth-pass__stub button').attributes('type')).toBe('submit')
    for (const invalid of ['', '   ', 'ABC', 'ABCD-12345', 'ABC!-1234']) {
      await input.setValue(invalid)
      expect(page.get('button').attributes('disabled')).toBeDefined()
      await page.get('form').trigger('submit')
    }
    checkRequests()
    await input.setValue(' abcd 1234 ')
    expect(page.get('button').attributes('disabled')).toBeUndefined()
    checkRequests()
    await page.get('form').trigger('submit')
    await flushPromises()
    expect(page.get('code').text()).toBe(userCode)
    expect(document.activeElement).toBe(page.get('h1').element)
    expect(page.get('code').attributes('aria-label')).toBe('授权码 A B C D - 1 2 3 4')
    expect(page.text()).toContain('云游君')
    expect(page.text()).toContain('Laptop')
    expect(page.text()).toContain(consent.clientId)
    expect(page.text()).toContain('读取你的会员等级与到期时间')
    expect(page.text()).toContain('此权限不能调用模型或扣除点数')
    expect(page.text()).toContain('other:read')
    expect(page.get('.auth-pass__stub').findAll('button').map(el => el.text())).toEqual(['拒绝', '授权'])
    checkRequests({ action: 'describeDevice', userCode, errorFormat: 'result' })
  })

  it('checks a complete link code once and waits for an explicit decision', async () => {
    route.query.code = 'abcd1234'
    const checkRequests = setupTransport(consent)
    const page = await mountPage()
    await flushPromises()
    expect(page.get('code').text()).toBe(userCode)
    await page.get('form').trigger('submit')
    checkRequests({ action: 'describeDevice', userCode, errorFormat: 'result' })
  })

  it('does not pick an ambiguous code from a link', async () => {
    route.query.code = [userCode, 'EFGH-2345']
    const checkRequests = setupTransport()
    const page = await mountPage()
    expect(page.get('input').element.value).toBe('')
    checkRequests()
  })

  it.each(['拒绝', '授权'])('locks both actions while %s is pending', async (label) => {
    const checkRequests = setupTransport(consent)
    const page = await mountLink()
    let finish!: (value: ReturnType<typeof httpResponse>) => void
    vi.mocked($fetch.raw).mockReturnValueOnce(new Promise((resolve) => {
      finish = resolve
    }))
    const buttons = page.findAll('button')
    const selected = buttons.find(button => button.text() === label)!
    await selected.trigger('click')
    await flushPromises()
    expect(selected.attributes('aria-busy')).toBe('true')
    for (const button of buttons) {
      expect(button.attributes('disabled')).toBeDefined()
      await button.trigger('click')
    }
    checkRequests(
      { action: 'describeDevice', userCode, errorFormat: 'result' },
      { action: label === '授权' ? 'approveDevice' : 'denyDevice', userCode, errorFormat: 'result' },
    )
    finish(httpResponse({ ok: true }))
    await flushPromises()
    expect(page.find('button').exists()).toBe(false)
    expect(page.find('code').exists()).toBe(false)
    expect(page.find('.auth-pass__stub').exists()).toBe(false)
  })

  it.each([
    ['approveDevice', '授权', '授权成功'],
    ['denyDevice', '拒绝', '已拒绝授权'],
  ])('describes the code and submits %s', async (action, label, confirmation) => {
    const checkRequests = setupTransport(consent, { ok: true })
    const page = await mountLink()
    expect(page.text()).toContain('授权 云乐坊')
    await page.findAll('button').find(button => button.text() === label)!.trigger('click')
    await flushPromises()
    expect(page.text()).toContain(confirmation)
    expect(document.activeElement).toBe(page.get('h1').element)
    checkRequests({ action: 'describeDevice', userCode, errorFormat: 'result' }, { action, userCode, errorFormat: 'result' })
  })

  it('rejects an incomplete description and never shows provider text', async () => {
    const checkRequests = setupTransport({ clientId: 'desktop-test', message: 'internal failure' })
    const page = await mountLink()
    expect(page.get('h1').text()).toContain('无法授权')
    expect(page.text()).not.toContain('internal failure')
    expect(page.findAll('button').map(button => button.text())).toEqual(['手动输入授权码'])
    checkRequests({ action: 'describeDevice', userCode, errorFormat: 'result' })
  })

  it('allows a new code after a malformed link without sending the original value', async () => {
    route.query.code = 'XYZ'
    const checkRequests = setupTransport(consent)
    const page = await mountPage()
    expect(page.text()).toContain('授权码格式有误')
    checkRequests()
    await page.get('input').setValue(userCode)
    expect(page.text()).not.toContain('授权码格式有误')
    await page.get('button').trigger('click')
    await flushPromises()
    expect(page.get('code').text()).toBe(userCode)
    checkRequests({ action: 'describeDevice', userCode, errorFormat: 'result' })
  })

  it('shows an expired code from a result envelope', async () => {
    const checkRequests = setupTransport({ ok: false, error: { code: 'device_code_expired' } })
    const page = await mountLink()
    expect(page.get('[role="alert"]').text()).toContain('授权码已过期')
    await page.get('button').trigger('click')
    expect(page.get('input').element.value).toBe('')
    expect(page.get('button').attributes('disabled')).toBeDefined()
    checkRequests({ action: 'describeDevice', userCode, errorFormat: 'result' })
  })

  it('lists devices and removes the revoked device', async () => {
    const checkRequests = setupTransport({ devices: [device] }, { revoked: true })
    const { refresh, devices, revoke } = useDesktopDevices()
    await refresh()
    expect(devices.value).toEqual([device])
    expect(await revoke(device.appId, device.deviceId)).toBe(true)
    expect(devices.value).toEqual([])
    checkRequests({ action: 'listDevices' }, { action: 'revokeDevice', appId: device.appId, deviceId: device.deviceId })
  })
})

it.each([
  { ok: false, error: { code: 'login_required' } },
  { code: 'login_required', error: 'login_required' },
])('preserves the code from an HTTP failure without replaying the revoke', async (body) => {
  getSession.mockResolvedValue({ data: { session: { access_token: 'token' } } })
  vi.spyOn($fetch, 'raw').mockResolvedValueOnce(httpResponse(body, 401))
  const { revoke } = useDesktopDevices()
  await expect(revoke(device.appId, device.deviceId)).rejects.toMatchObject({ code: 'login_required' })
})

it('keeps approval available for retry after an HTTP server error', async () => {
  getSession.mockResolvedValue({ data: { session: { access_token: 'token' } } })
  vi.spyOn($fetch, 'raw')
    .mockResolvedValueOnce(httpResponse(consent))
    .mockResolvedValueOnce(httpResponse({ code: 'server_error' }, 503))
  const page = await mountLink()
  await page.findAll('button').find(button => button.text() === '授权')!.trigger('click')
  await flushPromises()
  expect(page.text()).toContain('授权 云乐坊')
})

it('rejects unauthenticated callers without falling back to CloudBase SDK', async () => {
  getSession.mockResolvedValue({ data: { session: null } })
  const { revoke } = useDesktopDevices()
  await expect(revoke(device.appId, device.deviceId)).rejects.toMatchObject({ code: 'login_required' })
})
