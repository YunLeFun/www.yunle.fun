import { verifiedTodoWindowsVersion } from '../utils/todo-windows-release'

const indexUrl = 'https://raw.githubusercontent.com/YunLeFun/todo/main/apps/windows/updates.json'

// Cache only a verified version. Download URLs are always constructed locally.
const loadVersion = defineCachedFunction(async () => {
  const index = await $fetch<unknown>(indexUrl, {
    responseType: 'json',
    timeout: 3000,
    retry: 0,
    redirect: 'error',
  })
  const version = verifiedTodoWindowsVersion(index)
  if (!version)
    throw new Error('Invalid Windows release index')
  return version
}, { name: 'todo-windows-version', maxAge: 300, swr: true })

export default defineEventHandler(async () => {
  try {
    return { version: await loadVersion() }
  }
  catch {
    throw createError({ statusCode: 502, statusMessage: 'Windows release unavailable' })
  }
})
