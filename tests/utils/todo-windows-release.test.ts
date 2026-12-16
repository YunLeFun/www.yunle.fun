import { describe, expect, it } from 'vitest'
import { verifiedTodoWindowsVersion } from '../../server/utils/todo-windows-release'
import index from '../fixtures/todo-windows-0.3.1.json'

// Public release metadata signed by the Windows publisher. No signing key is needed in CI.
const release = index[0]!
const [x64, arm64] = release.assets

describe('todo Windows downloads', () => {
  it('accepts the official signed pair regardless of asset order', () => {
    expect(verifiedTodoWindowsVersion(index, '0.3.1')).toBe('0.3.1')
    expect(verifiedTodoWindowsVersion(index)).toBeNull()
    expect(verifiedTodoWindowsVersion([{ ...release, assets: [arm64, x64] }], '0.3.1')).toBe('0.3.1')
  })

  it.each([
    null,
    [],
    [{ ...release, draft: true }],
    [{ ...release, prerelease: true }],
    [{ ...release, tag_name: 'windows-v0.3.2' }],
    [{ ...release, tag_name: 'windows-v0.3.1/../../other' }],
    [{ ...release, assets: [x64] }],
    [{ ...release, assets: [x64, x64, arm64] }],
    [{ ...release, assets: [x64, { ...arm64, digest: x64!.digest }] }],
    [{ ...release, assets: [arm64, { ...x64, signature: arm64!.signature }] }],
  ].map(value => ({ value })))('rejects invalid or incomplete metadata (%#)', ({ value }) => {
    expect(verifiedTodoWindowsVersion(value, '0.3.1')).toBeNull()
  })
})
