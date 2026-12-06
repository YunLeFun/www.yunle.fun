import type { AcquisitionAuthMethod } from '~/utils/acquisition'
import type { AcquisitionRetryTrigger } from '~/utils/acquisition-retry'
import type { FinanceHttpFetch } from '~/utils/yunle-finance-http'
import { clearPendingAcquisition, readPendingAcquisition, writePendingAcquisition } from '~/utils/acquisition-pending'
import { createAcquisitionRetry } from '~/utils/acquisition-retry'
import { clearAcquisitionAttempt, currentAcquisitionAttempt, oauthAcquisitionAttempt, setAcquisitionAuthMethod } from '~/utils/acquisition-storage'
import { callYunleRestTransport, FinanceHttpError, resolveFinanceOrigin } from '~/utils/yunle-finance-http'

export { ACQUISITION_WRITE_TIMEOUT_MS } from '~/utils/acquisition-retry'
type AcquisitionAuth = Pick<ReturnType<typeof useYunleAuthClient>, 'getSession'>
export interface UseAuthAcquisitionOptions {
  financeOrigin?: string
  httpFetch?: FinanceHttpFetch
}
const recorders = new WeakMap<AcquisitionAuth, ReturnType<typeof createAcquisitionRetry>>()

function configuredFinanceOrigin(options?: UseAuthAcquisitionOptions): string {
  if (options?.financeOrigin !== undefined)
    return resolveFinanceOrigin(options.financeOrigin)
  try {
    const pub = typeof useRuntimeConfig === 'function' ? useRuntimeConfig().public : undefined
    return resolveFinanceOrigin(pub?.financeOrigin)
  }
  catch {
    return resolveFinanceOrigin(undefined)
  }
}

export function useAuthAcquisition(auth?: AcquisitionAuth, options?: UseAuthAcquisitionOptions) {
  function recorder() {
    if (!auth)
      return null
    let value = recorders.get(auth)
    if (!value) {
      value = createAcquisitionRetry({
        now: Date.now,
        currentAttempt: currentAcquisitionAttempt,
        readPending: readPendingAcquisition,
        writePending: writePendingAcquisition,
        clearPending: clearPendingAcquisition,
        clearAttempt: clearAcquisitionAttempt,
        async authenticatedUid() {
          const response = await auth.getSession()
          if (response.error) {
            const isSignedOut = response.error.code === 'unauthenticated'
              && response.error.message === 'credentials not found'
            if (!isSignedOut)
              throw response.error
            return null
          }
          const session = response.data?.session
          return session && typeof session.access_token === 'string' && session.access_token && typeof session.user?.id === 'string' && session.user.id
            ? session.user.id
            : null
        },
        async send(pending) {
          const origin = configuredFinanceOrigin(options)
          try {
            return await callYunleRestTransport(
              '/v1/account/acquisitions',
              { origin, auth, httpFetch: options?.httpFetch },
              {
                method: 'POST',
                body: { expectedUserId: pending.userId, context: pending.context, authMethod: pending.authMethod },
                requiresAuth: true,
              },
            )
          }
          catch (err) {
            if (err instanceof FinanceHttpError) {
              if (err.data && typeof err.data === 'object' && (err.data as Record<string, unknown>).ok === false)
                return err.data
              return {
                ok: false,
                code: err.code || 'acquisition_unavailable',
                error: err.message,
                statusCode: err.httpStatus,
                retryable: err.httpStatus === 503 && err.code !== 'acquisition_not_configured' && err.code !== 'acquisition_service_unconfigured',
              }
            }
            throw err
          }
        },
        // eslint-disable-next-line no-console -- Safe structured outcomes are required for diagnosing delivery.
        log: event => console.info('[acquisition]', event),
      })
      recorders.set(auth, value)
    }
    return value
  }

  async function recordAfterAuthentication(authMethod: AcquisitionAuthMethod, authenticatedUid?: string): Promise<void> {
    const attempt = setAcquisitionAuthMethod(authMethod)
    if (!attempt || attempt.sso || !authenticatedUid)
      return
    await recorder()?.start(attempt, authenticatedUid)
  }

  async function resumeAfterSessionRecovery(authenticatedUid?: string, trigger: AcquisitionRetryTrigger = 'session_recovery'): Promise<void> {
    if (!authenticatedUid)
      return
    const pending = readPendingAcquisition()
    if (!pending)
      return
    // The real SDK session is checked again before every request. Do not capture
    // the current page or rebuild the frozen pending from another account.
    await recorder()?.resume(trigger)
  }

  async function recordAfterOAuthAuthentication(authMethod: AcquisitionAuthMethod, authenticatedUid: string, state: string | null): Promise<void> {
    const attempt = oauthAcquisitionAttempt(state, authMethod)
    if (!attempt || attempt.sso)
      return
    await recorder()?.start(attempt, authenticatedUid)
  }

  function ssoAcquisition(clientId: string, redirectUri: string, nonce: string) {
    const attempt = currentAcquisitionAttempt()
    return attempt?.sso?.clientId === clientId && attempt.sso.redirectUri === redirectUri && attempt.sso.nonce === nonce
      ? { acquisition: attempt.context, acquisitionAuthMethod: attempt.authMethod }
      : undefined
  }

  return { recordAfterAuthentication, recordAfterOAuthAuthentication, resumeAfterSessionRecovery, ssoAcquisition, setAcquisitionAuthMethod }
}
