export const homePage = {
  title: '云之彼端，[乐趣]{class="ylf-gradient-text ylf-gradient-text--sun"}无限',
  headline: '云端应用集合',
  seo: {
    title: '云乐坊 YunLeFun｜在线工具、创作应用与小游戏',
    description: '在云乐坊发现在线工具、创作应用和小游戏。用云食册按食材查菜谱，用云待办管理跨端任务，或在云乐坊间和好友联机。无需注册即可浏览应用。',
  },
  hero: {
    examples: [
      { prefix: '用', name: '云食册', to: '/apps/cook', suffix: '按食材找菜谱，' },
      { prefix: '用', name: '云待办', to: '/apps/todo', suffix: '安排今天的任务，' },
      { prefix: '或去', name: '云乐坊间', to: '/apps/play', suffix: '和朋友玩一局小游戏。' },
    ],
    links: [
      {
        label: '浏览应用',
        icon: 'i-lucide-arrow-right',
        trailing: true,
        to: '/explore',
        size: 'xl' as const,
      },
      {
        label: '创建账号',
        icon: 'i-lucide-user-plus',
        size: 'xl' as const,
        color: 'neutral' as const,
        variant: 'outline' as const,
        to: '/signup',
      },
    ],
    // 首屏漂浮的应用气球只取自带本地图标的官方应用，避免首屏等待远程图片。
    balloons: [
      { appId: 'play', name: '云乐坊间', href: 'https://play.yunle.fun' },
      { appId: 'wenta', name: '问 TA', href: 'https://wenta.yunle.fun' },
      { appId: 'cook', name: '云食册', href: 'https://cook.yunle.fun' },
      { appId: 'drive', name: '云乐盘', href: 'https://drive.yunle.fun' },
      { appId: 'cms', name: '云栈', href: 'https://cms.yunle.fun' },
    ],
  },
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
