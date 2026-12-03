// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useDesktopDevices } from '../../app/composables/useDesktopDevices'
import LinkPage from '../../app/pages/link.vue'

const { callFunction, getSession } = vi.hoisted(() => ({
  callFunction: vi.fn(),
  getSession: vi.fn(),
}))
vi.mock('../../app/composables/useCloudbase', () => ({
  useCloudbase: () => ({ app: { callFunction }, auth: { getSession } }),
}))
mockNuxtImport('useTcbAuth', () => () => ({ user: ref({ id: 'user-1' }) }))

const userCode = 'ABCD-1234'
const device = { appId: 'yunle', deviceId: 'd1', deviceName: 'Laptop', createdAt: 1, lastSeenAt: 2 }
const consent = { displayName: '云乐坊', scope: [], deviceName: device.deviceName }

function httpResponse(body: unknown, status = 200) {
  return Object.assign(Response.json(body, { status }), { _data: body })
}

async function mountLink() {
  const page = await mountSuspended(LinkPage, {
    global: { stubs: { Icon: true, AppButton: { template: '<button><slot /></button>' } } },
  })
  await page.get('input').setValue(userCode)
  await page.get('button').trigger('click')
  await flushPromises()
  return page
}

beforeEach(() => {
  callFunction.mockReset()
  getSession.mockReset()
})
enableAutoUnmount(afterEach)
afterEach(() => vi.restoreAllMocks())

describe.each(['Bearer', 'CloudBase'] as const)('desktop-auth via %s', (transport) => {
  function setupTransport(...results: unknown[]) {
    const http = vi.spyOn($fetch, 'raw').mockRejectedValue(new Error('Unexpected HTTP request'))
    getSession.mockResolvedValue({ data: { session: { access_token: transport === 'Bearer' ? ' token ' : '  ' } } })
    for (const result of results) {
      if (transport === 'Bearer')
        http.mockResolvedValueOnce(httpResponse(result))
      else
        callFunction.mockResolvedValueOnce({ result })
    }
    return (...payloads: Record<string, unknown>[]) => {
      if (transport === 'Bearer') {
        expect(callFunction).not.toHaveBeenCalled()
        expect(http.mock.calls).toEqual(payloads.map(body => ['https://api.yunle.fun/desktop-auth', expect.objectContaining({
          method: 'POST',
          headers: { 'content-type': 'application/json', 'authorization': 'Bearer token' },
          body,
        })]))
      }
      else {
        expect(http).not.toHaveBeenCalled()
        expect(callFunction.mock.calls).toEqual(payloads.map(data => [{ name: 'desktop-auth', data }]))
      }
    }
  }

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
    checkRequests({ action: 'describeDevice', userCode, errorFormat: 'result' }, { action, userCode, errorFormat: 'result' })
  })

  it('shows an expired code from a result envelope', async () => {
    const checkRequests = setupTransport({ ok: false, error: { code: 'device_code_expired' } })
    const page = await mountLink()
    expect(page.text()).toContain('授权码已过期')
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
  expect(callFunction).not.toHaveBeenCalled()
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
  expect(callFunction).not.toHaveBeenCalled()
})

it('propagates a legacy SDK error with its original code', async () => {
  getSession.mockResolvedValue({ data: { session: null } })
  const error = Object.assign(new Error('Device revoked'), { code: 'grant_revoked' })
  callFunction.mockRejectedValueOnce(error)
  const { revoke } = useDesktopDevices()
  await expect(revoke(device.appId, device.deviceId)).rejects.toBe(error)
})
