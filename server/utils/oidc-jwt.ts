import { Buffer } from 'node:buffer'

export function decodeServerJwtExpMs(token: string | null | undefined): number | null {
  if (!token)
    return null
  const parts = token.split('.')
  if (parts.length !== 3 || !parts[1])
    return null
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const parsed = JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as { exp?: unknown }
    return typeof parsed.exp === 'number' && Number.isFinite(parsed.exp)
      ? parsed.exp * 1000
      : null
  }
  catch {
    return null
  }
}
