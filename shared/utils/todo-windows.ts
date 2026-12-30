export const todoWindowsFallbackVersion = '0.3.10'

export function todoWindowsDownloads(version: string) {
  const base = `https://github.com/YunLeFun/todo/releases/download/windows-v${version}`
  return {
    installerUrl: `${base}/yuntodo-windows-x64.zip`,
    arm64Url: `${base}/yuntodo-windows-arm64.zip`,
  }
}

export const todoWindowsFallback = todoWindowsDownloads(todoWindowsFallbackVersion)
