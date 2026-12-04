/**
 * 认证 Composable - 统一入口
 *
 * 整合认证状态与 YunLeFun ID OIDC 认证流程：
 * - auth/useAuthCore: 核心状态管理（user, loading, fetchUser, logout, checkAuthStatus, startLogin, completeCallback）
 */
import { useTcbAuthCore } from './auth/useAuthCore'

// 重新导出类型，保持原有导入路径兼容
export type {
  AuthState,
  TcbBindVerificationData,
  TcbOtpData,
  TcbResetPasswordData,
  TcbSignUpData,
  User,
  UserIdentity,
} from './auth/types'

export function useTcbAuth() {
  const core = useTcbAuthCore()

  return {
    // 核心状态
    user: readonly(core.user),
    loading: readonly(core.loading),
    error: readonly(core.error),
    authReady: readonly(core.authReady),
    isAuthenticated: core.isAuthenticated,
    // 新用户首次引导（OnboardingModal 消费）
    needsOnboarding: core.needsOnboarding,

    // YunLeFun ID OIDC
    startLogin: core.startLogin,
    completeCallback: core.completeCallback,
    getUserIdentities: async () => [],
    bindGitHub: async () => {
      await core.startLogin()
    },
    bindWeChat: async () => {
      await core.startLogin()
    },
    unbindIdentity: async (_provider?: string) => {},

    // 用户名
    setUsername: core.setUsername,

    // 通用
    logout: core.logout,
    fetchUser: core.fetchUser,
    checkAuthStatus: core.checkAuthStatus,
    clearAuth: core.clearAuth,
  }
}
