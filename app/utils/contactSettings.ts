export function contactSettingsUrl(mode: string, uid: string | undefined, channel: 'email' | 'phone') {
  if (mode !== 'postgres' || !uid)
    return undefined
  const url = new URL('https://auth.yunle.fun/account/contacts')
  url.hash = new URLSearchParams({ uid, channel }).toString()
  return url.href
}

export function securitySettingsUrl(mode: string, uid: string | undefined) {
  if (mode !== 'postgres' || !uid)
    return undefined
  return 'https://auth.yunle.fun/account/security'
}
