import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

// 只在预渲染首页内嵌阻塞首屏的样式。其他页面继续共享带内容哈希的外部缓存。
export async function inlineHomeStyles(html: string, clientDir: string) {
  const links = html.matchAll(/<link rel="stylesheet" href="(\/_nuxt\/(?:entry|yunlefun-kit)\.[\w-]+\.css)" crossorigin>/g)
  for (const [tag, href] of links) {
    if (!href)
      continue
    const css = await readFile(join(clientDir, href), 'utf8').catch(() => '')
    if (!css || /<\/style/i.test(css))
      continue
    // Vite 的相对地址以 /_nuxt/ 为基准；内嵌后改为站内绝对路径。
    const inline = css.replace(/url\((['"]?)\.\.\//g, 'url($1/')
    html = html.replace(tag, () => `<style>${inline}</style><link rel="stylesheet" href="${href}" disabled>`)
  }
  return html
}
