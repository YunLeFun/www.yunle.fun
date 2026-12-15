import { isManagedAvatarUrl } from '~/utils/avatar'

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string')
        resolve(reader.result)
      else reject(new Error('读取头像失败'))
    }
    reader.onerror = () => reject(reader.error || new Error('读取头像失败'))
    reader.readAsDataURL(file)
  })
}

export function useAvatarUpload() {
  const callRest = useYunleRest()

  async function uploadAvatar(file: File): Promise<string> {
    if (import.meta.server)
      throw new Error('头像上传服务不可用')

    const data = await readFileAsDataUrl(file)
    const result = await callRest<unknown>(
      '/v1/avatars',
      {
        method: 'POST',
        body: {
          contentType: file.type || 'image/jpeg',
          data,
        },
        requiresAuth: true,
      },
    )
    const url = result && typeof result === 'object' && 'fileID' in result ? result.fileID : null
    if (!isManagedAvatarUrl(url))
      throw new Error('头像上传失败')
    return url
  }

  return { uploadAvatar }
}
