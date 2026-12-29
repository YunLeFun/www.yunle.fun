const releaseDateFormat = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Use the same China Standard Time label for release and synchronization times. */
export function formatAppDateTime(timestamp: number): string {
  return releaseDateFormat.format(timestamp).replaceAll('/', '-')
}
