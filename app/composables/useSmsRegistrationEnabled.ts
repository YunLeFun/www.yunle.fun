export function useSmsRegistrationEnabled() {
  return String(useRuntimeConfig().public.smsRegistrationEnabled) === 'true'
}
