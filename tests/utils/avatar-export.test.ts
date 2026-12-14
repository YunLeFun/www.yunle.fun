import { describe, expect, it, vi } from 'vitest'
import { exportAvatarCanvasToFile } from '../../app/utils/avatar'

describe('exportAvatarCanvasToFile', () => {
  it('优先导出 WebP 文件且不再回退 JPEG', async () => {
    const toBlob = vi.fn((cb: BlobCallback, type?: string) => {
      cb(new Blob(['webp-bytes'], { type: type || 'image/webp' }))
    })

    const file = await exportAvatarCanvasToFile({ toBlob }, 0.85, 1_790_000_000_000)

    expect(file).not.toBeNull()
    expect(file?.name).toBe('avatar_1790000000000.webp')
    expect(file?.type).toBe('image/webp')
    expect(toBlob).toHaveBeenCalledTimes(1)
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/webp', 0.85)
  })

  it('当浏览器对 image/webp 静默回退为 image/png 时改用 JPEG', async () => {
    const toBlob = vi.fn((cb: BlobCallback, type?: string) => {
      if (type === 'image/webp')
        cb(new Blob(['png-bytes'], { type: 'image/png' }))
      else
        cb(new Blob(['jpeg-bytes'], { type: 'image/jpeg' }))
    })

    const file = await exportAvatarCanvasToFile({ toBlob }, 0.9, 1_790_000_000_001)

    expect(file).not.toBeNull()
    expect(file?.name).toBe('avatar_1790000000001.jpg')
    expect(file?.type).toBe('image/jpeg')
    expect(toBlob).toHaveBeenCalledTimes(2)
    expect(toBlob).toHaveBeenNthCalledWith(1, expect.any(Function), 'image/webp', 0.9)
    expect(toBlob).toHaveBeenNthCalledWith(2, expect.any(Function), 'image/jpeg', 0.9)
  })

  it('当 image/webp 返回 null 时回退 JPEG', async () => {
    const toBlob = vi.fn((cb: BlobCallback, type?: string) => {
      if (type === 'image/webp')
        cb(null)
      else
        cb(new Blob(['jpeg-bytes'], { type: 'image/jpeg' }))
    })

    const file = await exportAvatarCanvasToFile({ toBlob }, 0.85, 1_790_000_000_002)

    expect(file?.name).toBe('avatar_1790000000002.jpg')
    expect(file?.type).toBe('image/jpeg')
    expect(toBlob).toHaveBeenCalledTimes(2)
  })

  it('当 WebP 与 JPEG 均返回 null 时返回 null', async () => {
    const toBlob = vi.fn((cb: BlobCallback) => cb(null))

    const file = await exportAvatarCanvasToFile({ toBlob }, 0.85, 1_790_000_000_003)

    expect(file).toBeNull()
    expect(toBlob).toHaveBeenCalledTimes(2)
  })
})
