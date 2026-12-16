import { readFile, writeFile } from 'node:fs/promises'
import process from 'node:process'
import { getProduction, publicUrls, scanPages, submitUrls } from './lib/indexnow.mjs'

const file = process.argv[2]
if (!file)
  throw new Error('请指定快照文件路径')

const previous = await readFile(file, 'utf8').then(JSON.parse).catch((error) => {
  if (error.code !== 'ENOENT')
    throw error
  return null
})
const current = publicUrls(await getProduction('/sitemap.xml'))
if (![...current].some(url => url.includes('/apps/')))
  throw new Error('站点地图缺少应用目录，跳过本轮以免误报')
const { next, changed, allowed, failures, count } = await scanPages(previous, current)
console.log(`检查 ${count} 个网址，${failures.length} 个失败，${changed.size} 个变化`)
if (changed.size && !process.env.INDEXNOW_DRY_RUN) {
  const status = await submitUrls(changed, allowed)
  console.log(`IndexNow HTTP ${status}`, [...changed])
}
// 提交异常时不更新快照，下次重试同一批变更。
await writeFile(file, JSON.stringify(next))
