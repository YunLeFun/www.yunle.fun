import cmsIcon from '@yunlefun/icons/svg/cms-app-icon?url&no-inline'
import cookIcon from '@yunlefun/icons/svg/cook-app-icon?url&no-inline'
import fcIcon from '@yunlefun/icons/svg/fc-app-icon?url&no-inline'
import homeIcon from '@yunlefun/icons/svg/home-app-icon?url&no-inline'
import playIcon from '@yunlefun/icons/svg/play-app-icon?url&no-inline'
import smapIcon from '@yunlefun/icons/svg/smap-app-icon?url&no-inline'
import supportIcon from '@yunlefun/icons/svg/support-app-icon?url&no-inline'
import wentaIcon from '@yunlefun/icons/svg/wenta-app-icon?url&no-inline'
import driveIcon from '~/assets/icons/drive-app-icon.svg?url&no-inline'
import lifeIcon from '~/assets/icons/life-app-icon.svg?url&no-inline'
import todoIcon from '~/assets/icons/todo-app-icon.svg?url&no-inline'
import yunboxIcon from '~/assets/icons/yunbox-app-icon.svg?url&no-inline'
import yunyanIcon from '~/assets/icons/yunyan-app-icon.svg?url&no-inline'
import { isOfficialOwner } from './apps'

// Full app icons include their own background and optical spacing. The card
// applies the display mask once, without adding another layer of padding.
// Use cacheable URLs because the same icons repeat in the prerendered homepage.
export const appIcons: Readonly<Record<string, string>> = {
  // Follow Studio releases directly, including on the prerendered homepage.
  'advjs-studio': 'https://studio.advjs.org/brand/advjs-studio-app-icon.svg',
  'cms': cmsIcon,
  'cook': cookIcon,
  'drive': driveIcon,
  'fc': fcIcon,
  'home': homeIcon,
  'life': lifeIcon,
  'play': playIcon,
  'smap': smapIcon,
  'support': supportIcon,
  'todo': todoIcon,
  'wenta': wentaIcon,
  'yunbox': yunboxIcon,
  'yunyan': yunyanIcon,
}

// Drive owns its complete app icon. The local copy comes from
// YunLeFun/drive/packages/ui/assets/drive-app-icon.svg and supports previews
// and offline fallback while the stable hosted URL follows product releases.
export const registryAppIconIds: ReadonlySet<string> = new Set(['drive'])

const legacyAppIconUrlOverrides: Readonly<Record<string, string>> = {
  'https://play.yunle.fun/games/paper-star/icon.png': 'https://assets.play.yunle.fun/games/paper-star/runtime/v2/icon.png',
}

export function resolveAppIconSrc(
  app: { slug?: string | null, logo?: string | null, icon?: string | null, ownerLogin?: string | null, isOfficial?: boolean },
  options: { preferLogo?: boolean } = {},
): string | undefined {
  const slug = app.slug?.trim()
  const hasOwnerContext = app.ownerLogin !== undefined || app.isOfficial !== undefined
  const canUseOfficialIcon = !hasOwnerContext || Boolean(app.isOfficial) || isOfficialOwner(app.ownerLogin)
  if (slug && canUseOfficialIcon && !registryAppIconIds.has(slug) && appIcons[slug])
    return appIcons[slug]

  const primary = options.preferLogo
    ? (app.logo || app.icon)
    : (app.icon || app.logo)
  const trimmed = primary?.trim()
  if (!trimmed)
    return undefined

  return legacyAppIconUrlOverrides[trimmed] ?? trimmed
}
