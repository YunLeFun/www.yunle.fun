import { describe, expect, it } from 'vitest'
import { resolveSaierWindowsRelease, saierWindowsFallback } from '../../app/utils/saier-release'

const installer = 'https://dl.yunle.fun/saier/studio-v0.4.0/Saier-Studio-windows-x86_64-setup.exe'
const portable = 'https://dl.yunle.fun/saier/studio-v0.4.0/Saier-Studio-windows-x86_64.zip'
const stable = {
  schemaVersion: 1,
  product: 'Saier Studio',
  version: '0.4.0',
  tag: 'studio-v0.4.0',
  prerelease: false,
  assets: { windowsX64Installer: { url: installer }, windowsX64Zip: { url: portable } },
}

describe('saier Windows downloads', () => {
  it('uses both CDN files from the same stable release', () => {
    expect(resolveSaierWindowsRelease(stable)).toEqual({ installer, portable })
  })

  it.each([
    null,
    { ...stable, prerelease: true },
    { ...stable, tag: 'studio-v0.4.1' },
    { ...stable, assets: {} },
    { ...stable, assets: { ...stable.assets, windowsX64Installer: { url: 'https://example.org/setup.exe' } } },
    { ...stable, assets: { ...stable.assets, windowsX64Zip: { url: portable.replace('0.4.0', '0.3.0') } } },
  ])('retains GitHub links for missing, untrusted or inconsistent releases (%#)', (manifest) => {
    expect(resolveSaierWindowsRelease(manifest)).toBe(saierWindowsFallback)
  })
})
