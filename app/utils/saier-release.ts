const base = 'https://dl.yunle.fun/saier'
const github = 'https://github.com/YunYouJun/saier/releases/latest/download'
const setup = 'Saier-Studio-windows-x86_64-setup.exe'
const zip = 'Saier-Studio-windows-x86_64.zip'
const macosNativeDmg = 'Saier-Native-macos-arm64.dmg'
const macosLegacyDmg = 'Saier-Studio-macos-arm64.dmg'

export interface SaierWindowsRelease {
  version: string | null
  publishedAt?: string
  installer: string
  portable: string
  macosDmg: string | null
}

export const saierManifestUrl = `${base}/studio-latest.json`
export const saierMacosFallback = `${github}/${macosNativeDmg}`
export const saierWindowsFallback: SaierWindowsRelease = {
  version: null,
  installer: `${github}/${setup}`,
  portable: `${github}/${zip}`,
  macosDmg: null,
}

/** Only use matching assets from one stable release on the official CDN. */
export function resolveSaierWindowsRelease(value: unknown): SaierWindowsRelease {
  if (!value || typeof value !== 'object')
    return saierWindowsFallback
  const manifest = value as Record<string, unknown>
  const version = manifest.version
  if (manifest.schemaVersion !== 1 || manifest.product !== 'Saier Studio' || manifest.prerelease !== false
    || typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version) || manifest.tag !== `studio-v${version}`) {
    return saierWindowsFallback
  }

  const assets = manifest.assets as Record<string, { url?: unknown } | null> | undefined
  const installer = `${base}/studio-v${version}/${setup}`
  const portable = `${base}/studio-v${version}/${zip}`
  if (assets?.windowsX64Installer?.url !== installer || assets.windowsX64Zip?.url !== portable)
    return saierWindowsFallback

  const expectedNativeDmg = `${base}/studio-v${version}/${macosNativeDmg}`
  const expectedLegacyDmg = `${base}/studio-v${version}/${macosLegacyDmg}`
  const macosDmg = assets?.macosNativeArm64Dmg?.url === expectedNativeDmg
    ? expectedNativeDmg
    : assets?.macosArm64Dmg?.url === expectedLegacyDmg
      ? expectedLegacyDmg
      : null

  const publishedAt = manifest.publishedAt
  const validDate = typeof publishedAt === 'string'
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(publishedAt)
    && Number.isFinite(Date.parse(publishedAt))

  return { version, installer, portable, macosDmg, publishedAt: validDate ? publishedAt : undefined }
}
