const wholePoints = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 })

// Count-up animations may pass fractional units. Ledger values are integer thousandths.
function formatUnits(units: number, scale: number, digits: number): string {
  const magnitude = Math.abs(units)
  const fraction = String(magnitude % scale).padStart(digits, '0').replace(/0+$/, '')
  const whole = wholePoints.format(Math.floor(magnitude / scale))
  return (units < 0 ? '-' : '') + whole + (fraction ? `.${fraction}` : '')
}

export function formatAiPoints(microPoints: number): string {
  return formatUnits(Math.round(microPoints), 1000, 3)
}

export function formatAiPointBalance(microPoints: number): string {
  if (microPoints > 0 && microPoints < 10)
    return '<0.01'
  return formatUnits(Math.round(microPoints / 10), 100, 2)
}
