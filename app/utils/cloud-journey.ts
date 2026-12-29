/** Static hosting may canonicalize /apps to /apps/. Both use the same scene anchor. */
export function getCloudJourneyPath(path: string): '/' | '/apps' | null {
  const normalized = path.replace(/\/+$/, '') || '/'
  return normalized === '/' || normalized === '/apps' ? normalized : null
}
