import process from 'node:process'
import { getProduction, origin, publicUrls, submitUrls } from './lib/indexnow.mjs'

const paths = process.argv.slice(2)
if (!paths.length || paths.some(path => !path.startsWith('/')))
  throw new Error('用法：pnpm indexnow / /explore /apps/cook')

const allowed = publicUrls(await getProduction('/sitemap.xml'))
const urls = paths.map(path => origin + path)
const status = await submitUrls(urls, allowed)
console.log(`IndexNow HTTP ${status}`, [...new Set(urls)])
