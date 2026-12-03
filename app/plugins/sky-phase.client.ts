/**
 * 挂载后按当地时辰给 <html> 写 data-sky-phase（dawn / day / golden / night），
 * 晴空背景据此叠一层天色（见 main.css「随时辰变化的天色」与 atmosphere-tokens.css）。
 * 写在 <html> 上而不是组件里，服务端渲染与首帧都没有这个属性，不会 hydration 不一致；
 * 每分钟及标签页切回前台时重新判断，持续打开的页面也会跟上天色，同时保留用户的手动预览选择。
 */
export default defineNuxtPlugin((nuxtApp) => {
  const { restoreOverride, syncAutoPhase } = useSkyPhase()
  const apply = () => {
    syncAutoPhase(new Date().getHours())
  }
  nuxtApp.hook('app:mounted', () => {
    restoreOverride()
    apply()
  })
  useIntervalFn(apply, 60_000)
  useEventListener(document, 'visibilitychange', () => {
    if (!document.hidden)
      apply()
  })
})
