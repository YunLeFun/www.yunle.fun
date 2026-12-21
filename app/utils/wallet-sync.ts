export const walletChangeKey = 'yunle:wallet-change'

/** 只向同源的其他标签页发送失效信号，不持久化余额或用户信息。 */
export function notifyWalletChange() {
  if (import.meta.server)
    return
  try {
    localStorage.setItem(walletChangeKey, String(Date.now()))
  }
  catch {
    // 隐私模式禁用存储时，窗口重新激活仍会同步。
  }
}
