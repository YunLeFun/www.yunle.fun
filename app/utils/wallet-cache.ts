import type { OrderSummary, RewardHistoryItem } from '~/composables/useCoin'
import type { SignInDay, SignInStatus } from '~/composables/useSignIn'
import type { AccountSnapshot, CoinTransaction } from '~/types/payment'

const WALLET_CACHE_PREFIX = 'ylf:wallet:v1:'
const WALLET_CACHE_TTL_MS = 5 * 60 * 1000

export interface WalletCacheSnapshot {
  savedAt: number
  account: AccountSnapshot | null
  transactions: CoinTransaction[]
  nextSkip: number | null
  orders: OrderSummary[]
  orderNextSkip: number | null
  rewards: RewardHistoryItem[]
  rewardNextSkip: number | null
  rewardRestricted: boolean
  signInStatus: SignInStatus | null
  signInHistory: SignInDay[]
}

/**
 * Remove all persisted wallet SWR snapshots from sessionStorage on logout or account switch.
 */
export function clearWalletCache(): void {
  if (typeof sessionStorage === 'undefined')
    return
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i)
      if (key?.startsWith(WALLET_CACHE_PREFIX))
        sessionStorage.removeItem(key)
    }
  }
  catch {
    // Ignore storage access errors in restricted browsing contexts.
  }
}

export function readWalletSnapshot(uid: string): WalletCacheSnapshot | null {
  if (typeof sessionStorage === 'undefined')
    return null
  try {
    const raw = sessionStorage.getItem(`${WALLET_CACHE_PREFIX}${uid}`)
    if (!raw)
      return null
    const parsed = JSON.parse(raw) as Partial<WalletCacheSnapshot> | null
    if (!parsed || typeof parsed.savedAt !== 'number' || Date.now() - parsed.savedAt > WALLET_CACHE_TTL_MS)
      return null
    if (!Array.isArray(parsed.transactions) || !Array.isArray(parsed.orders) || !Array.isArray(parsed.rewards))
      return null
    return {
      savedAt: parsed.savedAt,
      account: parsed.account ?? null,
      transactions: parsed.transactions,
      nextSkip: parsed.nextSkip ?? null,
      orders: parsed.orders,
      orderNextSkip: parsed.orderNextSkip ?? null,
      rewards: parsed.rewards,
      rewardNextSkip: parsed.rewardNextSkip ?? null,
      rewardRestricted: Boolean(parsed.rewardRestricted),
      signInStatus: parsed.signInStatus ?? null,
      signInHistory: Array.isArray(parsed.signInHistory) ? parsed.signInHistory : [],
    }
  }
  catch {
    return null
  }
}

export function writeWalletSnapshot(uid: string, snapshot: WalletCacheSnapshot): void {
  if (typeof sessionStorage === 'undefined')
    return
  try {
    sessionStorage.setItem(`${WALLET_CACHE_PREFIX}${uid}`, JSON.stringify(snapshot))
  }
  catch {
    // Ignore quota or restricted storage errors.
  }
}
