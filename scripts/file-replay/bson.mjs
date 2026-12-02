import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'

const wrappers = new Set(['$numberInt', '$numberLong', '$numberDouble'])
function numericType(raw) {
  return raw && typeof raw === 'object' && !Array.isArray(raw) && Object.keys(raw).length === 1 && wrappers.has(Object.keys(raw)[0]) ? Object.keys(raw)[0] : null
}

// The source sends canonical Extended JSON. Never pass a pulled document through
// the relaxed BSON decoder before comparing its numeric widths with the archive.
export function plain(raw) {
  if (raw === null || typeof raw === 'string' || typeof raw === 'boolean')
    return raw
  if (Array.isArray(raw))
    return raw.map(plain)
  assert.ok(typeof raw === 'object', 'Unwrapped number or invalid BSON source')
  const type = numericType(raw)
  if (type) {
    const text = raw[type]
    const n = Number(text)
    assert.ok(typeof text === 'string' && Number.isSafeInteger(n), 'Unsafe BSON numeric conversion')
    if (type !== '$numberDouble')
      assert.ok(/^-?(?:0|[1-9]\d*)$/.test(text) && BigInt(text) === BigInt(n), 'Invalid BSON integer')
    return n
  }
  return Object.fromEntries(Object.entries(raw).map(([key, value]) => {
    assert.ok(!key.startsWith('$'), 'Unsupported BSON type')
    return [key, plain(value)]
  }))
}

export function typed(value, previous) {
  if (previous !== undefined && isDeepStrictEqual(plain(previous), value))
    return previous
  if (typeof value === 'number') {
    assert.ok(Number.isSafeInteger(value), 'Unsafe replay number')
    const old = numericType(previous)
    const fits = value >= -2147483648 && value <= 2147483647
    const type = old === '$numberDouble' || old === '$numberLong' ? old : fits ? '$numberInt' : '$numberLong'
    return { [type]: type === '$numberDouble' ? `${value}.0` : String(value) }
  }
  if (Array.isArray(value))
    return value.map((v, i) => typed(v, Array.isArray(previous) ? previous[i] : undefined))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, v]) => {
      assert.ok(!key.startsWith('$') && !key.includes('.') && !key.includes('\0'), 'Unsupported source field name')
      return [key, typed(v, previous && Object.hasOwn(previous, key) ? previous[key] : undefined)]
    }))
  }
  assert.ok(value === null || typeof value === 'string' || typeof value === 'boolean')
  return value
}
