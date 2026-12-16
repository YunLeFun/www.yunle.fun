import type { AppRecord } from '~/types/app'

// 公开目录中这条记录仍带有合成测试说明。上游改为产品文案后直接使用新内容。
export function withPublicDescription(app: AppRecord): AppRecord {
  if (app?.isOfficial && app.marketShortName === 'everything-generator' && app.description?.includes('生产合成测试'))
    return { ...app, description: '万物生成器，汇集文字、图像与趣味创意生成工具。' }
  return app
}
