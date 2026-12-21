// Only daily sign-in is safe to repeat after a lost POST response.
export const rewardRoutes = [
  { action: 'balance', method: 'GET', path: '/v1/account/me' },
  { action: 'status', method: 'GET', path: '/v1/account/signin/status' },
  { action: 'history', method: 'GET', path: '/v1/account/signin/history' },
  { action: 'claim', method: 'POST', path: '/v1/account/signin' },
  { action: 'rewards', method: 'GET', path: '/v1/billing/rewards' },
] as const
