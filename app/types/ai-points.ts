export interface AiPointAccount {
  initialized: boolean
  availableMicroPoints: number
  reservedMicroPoints: number
  activeReservationCount: number
  lifetimeGrantedMicroPoints: number
  lifetimeChargedMicroPoints: number
  updatedAt: number | null
}

export type { AiPointTransaction, AiPointTransactionPage } from '@yunlefun/auth/ledger'

export interface AiPointAccountResponse {
  schemaVersion: 2
  account: AiPointAccount
}

export interface AiPointExchangePolicy {
  enabled: boolean
  pointsPerCoin: number
  minCoin: number
  maxCoin: number
}

export interface AiPointExchangeResult {
  exchangeId: string
  coinAmount: number
  creditedMicroPoints: number
  coinBalance: number
  account: AiPointAccount
  deduped: boolean
}
