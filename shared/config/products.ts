export type ProductGroupId = 'life' | 'creative' | 'developer'

export interface ProductGroupDefinition {
  id: ProductGroupId
  label: string
  description: string
  slugs: readonly string[]
}

/** 官方旗舰展示分层名单（规范 URL 统一保持在 `/apps/:slug`）。 */
export const CURATED_PRODUCT_SLUGS = [
  'todo',
  'saier',
  'yunmerch',
  'cook',
  'life',
  'yunbox',
  'yunyan',
] as const

export type CuratedProductSlug = typeof CURATED_PRODUCT_SLUGS[number]

export const CURATED_PRODUCT_SLUG_SET: ReadonlySet<string> = new Set<string>(CURATED_PRODUCT_SLUGS)

export const CURATED_PRODUCT_GROUPS: readonly ProductGroupDefinition[] = [
  {
    id: 'life',
    label: '生活与效率',
    description: '长期陪伴日常的跨端应用',
    slugs: ['todo', 'cook', 'life'],
  },
  {
    id: 'creative',
    label: '创作工坊',
    description: '面向绘画、周边与创意生产的专业工具',
    slugs: ['saier', 'yunmerch'],
  },
  {
    id: 'developer',
    label: '开发者产品',
    description: '开源工具、素材托管与网站互动服务',
    slugs: ['yunbox', 'yunyan'],
  },
] as const

/** 旧短名 / 语义别名到规范短名的映射。 */
export const CURATED_PRODUCT_ALIASES: ReadonlyMap<string, CuratedProductSlug> = new Map<string, CuratedProductSlug>([
  ['merch', 'yunmerch'],
  ['comments', 'yunyan'],
])

/** 公开市场短名与 OAuth / SSO appId 不一致时的只读展示映射。 */
export const SSO_SLUG_ALIASES: ReadonlyMap<string, string> = new Map<string, string>([
  ['yunjian', 'cms'],
])

export function resolveCuratedProductAlias(slug?: string | null): string {
  const normalized = slug?.trim().toLowerCase() ?? ''
  if (!normalized)
    return ''
  return CURATED_PRODUCT_ALIASES.get(normalized) ?? normalized
}

export function isCuratedProductSlug(slug?: string | null): slug is CuratedProductSlug {
  const normalized = slug?.trim().toLowerCase() ?? ''
  if (!normalized)
    return false
  return CURATED_PRODUCT_SLUG_SET.has(normalized)
}

export function resolveCanonicalProductSlug(slug?: string | null): CuratedProductSlug | null {
  const resolved = resolveCuratedProductAlias(slug)
  return isCuratedProductSlug(resolved) ? resolved : null
}
