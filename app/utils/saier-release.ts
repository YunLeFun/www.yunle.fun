const base = 'https://dl.yunle.fun/saier'
const github = 'https://github.com/YunYouJun/saier/releases/latest/download'
const setup = 'Saier-Studio-windows-x86_64-setup.exe'
const zip = 'Saier-Studio-windows-x86_64.zip'

export const saierManifestUrl = `${base}/studio-latest.json`
export const saierWindowsFallback = {
  installer: `${github}/${setup}`,
  portable: `${github}/${zip}`,
}

/** Only use matching assets from one stable release on the official CDN. */
export function resolveSaierWindowsRelease(value: unknown): typeof saierWindowsFallback {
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
  return { installer, portable }
}
