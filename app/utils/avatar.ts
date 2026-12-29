import { hashDisplaySeed } from './displayName'

// 第一款沿用小云 Bot 的晴空蓝。顺序固定，让同一账号在各处显示同一片天空。
const cloudSkies = [
  '#24c6ff, #007aff',
  '#ffb16a, #ef526c',
  '#40dbcb, #008c9c',
  '#b6a2ff, #7151de',
  '#ff9dcd, #d73881',
  '#88d977, #14946e',
  '#7d97ff, #3833a8',
  '#ffce53, #ed761a',
]

export function defaultAvatarGradient(seed?: string | null) {
  const key = seed?.trim()
  const index = key ? hashDisplaySeed(key) % cloudSkies.length : 0
  return `linear-gradient(${cloudSkies[index]})`
}

const managedAvatar = /^https:\/\/assets\.yunle\.fun\/avatars\/[\w-]+\.(?:webp|png|jpe?g)$/i

export function isManagedAvatarUrl(value: unknown): value is string {
  return typeof value === 'string' && managedAvatar.test(value)
}

/** Only managed uploads and known identity provider images are displayable. */
export function normalizeAvatarSource(value?: string | null): string | null {
  const source = value?.trim()
  if (!source)
    return null
  if (isManagedAvatarUrl(source))
    return source
  return /^https:\/\/(?:avatars\.githubusercontent\.com|(?:thirdwx|wx|thirdqq|q[1-4])\.qlogo\.cn|lh[3-6]\.googleusercontent\.com)\/[^\s\\]+$/i.test(source)
    ? source
    : null
}

function canvasToBlob(
  canvas: Pick<HTMLCanvasElement, 'toBlob'>,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise(resolve => canvas.toBlob(resolve, type, quality))
}

/**
 * 优先导出为 WebP（体积更小且无 EXIF），若运行环境静默回退为 PNG 或不支持则回退 JPEG。
 */
export async function exportAvatarCanvasToFile(
  canvas: Pick<HTMLCanvasElement, 'toBlob'>,
  quality = 0.85,
  now = Date.now(),
): Promise<File | null> {
  const webpBlob = await canvasToBlob(canvas, 'image/webp', quality)
  if (webpBlob && webpBlob.type === 'image/webp')
    return new File([webpBlob], `avatar_${now}.webp`, { type: 'image/webp' })

  const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', quality)
  if (!jpegBlob)
    return null

  return new File([jpegBlob], `avatar_${now}.jpg`, { type: 'image/jpeg' })
}
