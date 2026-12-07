/** Client-reported acquisition context. Identity and application attribution are server-owned. */
export interface AcquisitionTouch {
  capturedAt: number
  landingHost: string
  landingPath: string
  referrerHost: string
  utmSource: string
  utmMedium: string
  utmCampaign: string
}

export interface AcquisitionContext {
  version: 1
  firstTouch: AcquisitionTouch | null
  registerTouch: AcquisitionTouch | null
}

export type AcquisitionAuthMethod = 'phone_otp' | 'email_otp' | 'github' | 'wx_open' | 'unknown'

const MAX_AGE = 30 * 24 * 60 * 60 * 1000

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function text(value: unknown, limit: number): string {
  return typeof value === 'string' ? [...value].filter(char => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127).join('').trim().slice(0, limit) : ''
}

function campaign(value: unknown): string {
  const input = text(value, 120)
  return /^[\p{L}\p{N}\p{M} ._/-]*$/u.test(input) ? input : ''
}

function host(value: unknown): string {
  const input = text(value, 253)
  if (!input || /[\s/@?#:\\]/.test(input))
    return ''
  try {
    return new URL(`https://${input}`).hostname
  }
  catch {
    return ''
  }
}

function touch(value: unknown, now: number): AcquisitionTouch | null {
  const input = record(value)
  if (!input || typeof input.capturedAt !== 'number'
    || !Number.isFinite(input.capturedAt) || input.capturedAt <= 0
    || input.capturedAt > now + 60_000 || input.capturedAt < now - MAX_AGE) {
    return null
  }
  const path = text(input.landingPath, 256)
  return {
    capturedAt: input.capturedAt,
    landingHost: host(input.landingHost),
    landingPath: path.startsWith('/') && !path.startsWith('//') ? path.split(/[?#]/)[0]! : '',
    referrerHost: host(input.referrerHost),
    utmSource: campaign(input.utmSource),
    utmMedium: campaign(input.utmMedium),
    utmCampaign: campaign(input.utmCampaign),
  }
}

export function readAcquisitionContext(value: unknown, now = Date.now()): AcquisitionContext | null {
  const input = record(value)
  if (input?.version !== 1)
    return null
  const firstTouch = touch(input.firstTouch, now)
  const registerTouch = touch(input.registerTouch, now)
  return firstTouch || registerTouch ? { version: 1, firstTouch, registerTouch } : null
}

export function parseAcquisitionContext(value: string | null, now = Date.now()): AcquisitionContext | null {
  if (!value || new TextEncoder().encode(value).length > 4096)
    return null
  try {
    return readAcquisitionContext(JSON.parse(value) as unknown, now)
  }
  catch {
    return null
  }
}

function referrerHost(referrer: string, landingHost: string): string {
  try {
    const url = new URL(referrer)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password)
      return ''
    const hostname = url.hostname
    // Our own login/application hops do not describe the upstream acquisition channel.
    return hostname === landingHost || hostname === 'yunle.fun' || hostname.endsWith('.yunle.fun')
      || hostname === 'cook.yunyoujun.cn'
      ? ''
      : hostname
  }
  catch {
    return ''
  }
}

export function captureAcquisitionTouch(url: URL, referrer: string, now = Date.now()): AcquisitionTouch {
  return {
    capturedAt: now,
    landingHost: url.hostname,
    landingPath: url.pathname.slice(0, 256),
    referrerHost: referrerHost(referrer, url.hostname),
    utmSource: campaign(url.searchParams.get('utm_source')),
    utmMedium: campaign(url.searchParams.get('utm_medium')),
    utmCampaign: campaign(url.searchParams.get('utm_campaign')),
  }
}
