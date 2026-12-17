import { describe, expect, it } from 'vitest'
import { formatAiPointBalance, formatAiPoints } from '../app/utils/ai-points'

describe('aI point display', () => {
  it.each([
    [0, '0', '0'],
    [1, '<0.01', '0.001'],
    [9, '<0.01', '0.009'],
    [10, '0.01', '0.01'],
    [14, '0.01', '0.014'],
    [15, '0.02', '0.015'],
    [995, '1', '0.995'],
    [1005, '1.01', '1.005'],
    [1250, '1.25', '1.25'],
    [1_000_000, '1,000', '1,000'],
    [Number.MAX_SAFE_INTEGER, '9,007,199,254,740.99', '9,007,199,254,740.991'],
  ] as const)('formats %i units separately for summaries and receipts', (value, balance, receipt) => {
    expect(formatAiPointBalance(value)).toBe(balance)
    expect(formatAiPoints(value)).toBe(receipt)
  })

  it('preserves signed transaction amounts', () => {
    expect(formatAiPoints(-1)).toBe('-0.001')
  })
})
