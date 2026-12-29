// 两处首页入口共用正式域名和本地图标，首屏无需等待应用目录接口。
const cook = { appId: 'cook', name: '云食册', href: 'https://cook.yunle.fun' }
const play = { appId: 'play', name: '云乐坊间', href: 'https://play.yunle.fun' }
const drive = { appId: 'drive', name: '云乐盘', href: 'https://drive.yunle.fun' }
const browseApps = { label: '浏览应用', to: '/apps' }
const wenta = { appId: 'wenta', name: '问 TA', href: 'https://wenta.yunle.fun' }

export const homePage = {
  title: '云之彼端，乐趣无限',
  seo: {
    title: '云乐坊 YunLeFun｜在线工具、创作应用与小游戏',
    description: '在云乐坊发现在线工具、创作应用和小游戏。用云食册按食材查菜谱，用云待办管理跨端任务，或在云乐坊间和好友联机。无需注册即可浏览应用。',
  },
  hero: {
    action: browseApps,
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
    title: '第一次来？',
    items: [
      {
        title: '挑一个应用',
        description: '在应用广场按名称或用途搜索。',
        to: '/apps',
      },
      {
        title: '打开试试',
        description: '点击上方的应用卡片，在新标签页体验。',
      },
      {
        title: '需要时再注册',
        description: '一个云乐坊账号可以登录多个应用。',
        to: '/signup',
      },
    ] as const,
  },
  cta: {
    title: '下一站，去哪里？',
    links: [
      browseApps,
      {
        label: '创建账号',
        to: '/signup',
        variant: 'outline' as const,
        icon: 'i-lucide-user-plus',
      },
    ],
  },
}
