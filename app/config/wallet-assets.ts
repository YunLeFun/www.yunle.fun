export const walletAssets = [
  { asset: 'coin', to: '/wallet', label: '云币', hint: '充值与明细', description: '签到或充值获得，用于按次消费，也可以兑换 AI 点数。' },
  { asset: 'points', to: '/wallet?asset=ai-points', label: 'AI 点数', hint: '兑换与明细', description: '用于 AI 创作，按实际用量结算。兑换后无法兑回云币。' },
] as const
