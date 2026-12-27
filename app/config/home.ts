// 两处首页入口共用正式域名和本地图标，首屏无需等待应用目录接口。
const cook = { appId: 'cook', name: '云食册', href: 'https://cook.yunle.fun' }
const play = { appId: 'play', name: '云乐坊间', href: 'https://play.yunle.fun' }
const drive = { appId: 'drive', name: '云乐盘', href: 'https://drive.yunle.fun' }
const wenta = { appId: 'wenta', name: '问 TA', href: 'https://wenta.yunle.fun' }

export const homePage = {
  title: '云之彼端，乐趣无限',
  seo: {
    title: '云乐坊 YunLeFun｜在线工具、创作应用与小游戏',
    description: '在云乐坊发现在线工具、创作应用和小游戏。用云食册按食材查菜谱，用云待办管理跨端任务，或在云乐坊间和好友联机。无需注册即可浏览应用。',
  },
  hero: {
    action: { label: '浏览应用', to: '/explore' },
    balloons: [
      play,
      wenta,
      cook,
      drive,
      { appId: 'cms', name: '云栈', href: 'https://cms.yunle.fun' },
    ],
  },
  quickApps: [
    { ...cook, task: '按冰箱里的食材找菜谱' },
    { ...play, task: '和朋友开一局小游戏' },
    { ...drive, task: '整理照片和文件' },
    { ...wenta, task: '和朋友聊个新话题' },
  ],
  journey: {
    headline: '从这里开始',
    title: '先逛应用，再决定是否创建账号',
    description: '浏览应用不需要先注册。找到感兴趣的作品后，再根据应用提示登录或创建账号。',
    items: [
      {
        title: '浏览当前应用',
        description: '查看云乐坊已经公开的官方应用。',
        icon: 'i-lucide-compass',
        to: '/explore',
        linkLabel: '浏览应用',
      },
      {
        title: '打开并体验',
        description: '先阅读应用介绍，再从详情页打开对应的在线体验。',
        icon: 'i-lucide-mouse-pointer-click',
      },
      {
        title: '需要时创建账号',
        description: '在需要保存状态或使用平台权益时，使用统一账号继续。',
        icon: 'i-lucide-user-round-check',
        to: '/signup',
        linkLabel: '创建账号',
      },
    ],
  },
  cta: {
    title: '从一朵有趣的云开始',
    description: '先看看目前有哪些应用。需要保存跨应用身份或平台权益时，再创建账号。',
    links: [
      {
        label: '浏览应用',
        to: '/explore',
        trailingIcon: 'i-lucide-arrow-right',
      },
      {
        label: '创建账号',
        to: '/signup',
        variant: 'outline' as const,
        icon: 'i-lucide-user-plus',
      },
    ],
  },
}
