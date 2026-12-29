import { DeviceAuthorizationError } from '~/utils/device-authorization'

export interface DeviceRequestDetails {
  userCode: string
  clientId: string
  displayName: string
  deviceName: string
  scope: string[]
}

type Status = 'input' | 'loading' | 'ready' | 'approving' | 'denying' | 'approved' | 'denied' | 'error'

export function useDeviceAuthorization() {
  const route = useRoute()
  const callDesktopAuth = useDesktopAuth()
  const status = shallowRef<Status>('input')
  const draft = shallowRef('')
  // 保留编辑时的光标位置。只在查询和核对时分组，不截断粘贴进来的多余字符。
  const compact = computed(() => draft.value.replace(/[\s-]/g, ''))
  const invalid = computed(() => !/^[a-z0-9]{0,8}$/i.test(compact.value))
  const complete = computed(() => !invalid.value && compact.value.length === 8)
  const device = shallowRef<DeviceRequestDetails | null>(null)
  const message = shallowRef('')
  const deciding = computed(() => status.value === 'approving' || status.value === 'denying')

  function reset() {
    message.value = ''
    device.value = null
    draft.value = ''
    status.value = 'input'
  }

  async function describe() {
    if (status.value !== 'input' || !complete.value)
      return
    status.value = 'loading'
    message.value = ''
    try {
      const code = compact.value.toUpperCase()
      const userCode = `${code.slice(0, 4)}-${code.slice(4)}`
      const details = await callDesktopAuth<Omit<DeviceRequestDetails, 'userCode'>>({
        action: 'describeDevice',
        userCode,
        errorFormat: 'result',
      })
      if (!details?.clientId || !Array.isArray(details.scope) || !details.scope.every(scope => typeof scope === 'string'))
        throw new Error('授权请求信息不完整')
      // 确认和拒绝始终使用已展示的请求，不重新读取草稿。
      device.value = { ...details, userCode }
      status.value = 'ready'
    }
    catch (err) {
      message.value = err instanceof DeviceAuthorizationError ? err.message : '暂时无法读取授权请求，请稍后重试。'
      status.value = 'error'
    }
  }

  async function decide(allow: boolean) {
    if (status.value !== 'ready' || !device.value)
      return
    status.value = allow ? 'approving' : 'denying'
    message.value = ''
    try {
      await callDesktopAuth({
        action: allow ? 'approveDevice' : 'denyDevice',
        userCode: device.value.userCode,
        errorFormat: 'result',
      })
      status.value = allow ? 'approved' : 'denied'
    }
    catch (err) {
      if (err instanceof DeviceAuthorizationError) {
        message.value = err.message
        status.value = 'error'
        return
      }
      message.value = '暂时无法提交，请稍后重试。'
      status.value = 'ready'
    }
  }

  onMounted(() => {
    const value = route.query.code
    if (typeof value === 'string' && value.trim()) {
      draft.value = value.trim()
      if (complete.value) {
        void describe()
      }
      else {
        draft.value = ''
        message.value = '授权码格式有误，请重新输入。'
      }
    }
  })

  return { status, draft, complete, invalid, device, message, deciding, describe, decide, reset }
}
