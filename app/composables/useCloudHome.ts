interface Entry { appId: string }
export interface HomeLayout {
  installedApps: Entry[]
  dockApps: Entry[]
  recentApps: (Entry & { usedAt: number })[]
  folders: { id: string, name: string, appIds: string[] }[]
  applicationSources: (Entry & { ownerLogin: string })[]
}
interface Home { revision: string | null, schemaVersion: number, configuration: HomeLayout }

export function pruneHome(layout: HomeLayout) {
  const installed = new Set(layout.installedApps.map(item => item.appId))
  const used = new Set([...installed, ...layout.recentApps.map(item => item.appId), ...layout.dockApps.map(item => item.appId)])
  layout.folders = layout.folders.map(folder => ({ ...folder, appIds: folder.appIds.filter(id => installed.has(id)) })).filter(folder => folder.appIds.length)
  layout.applicationSources = layout.applicationSources.filter(item => used.has(item.appId))
  return layout
}

export function useCloudHome() {
  const api = useMarket()
  const { user } = useTcbAuth()
  const read = () => api<Home>('apps/home-screen?schema=3')
  function write(home: Home, configuration: HomeLayout) {
    if (home.schemaVersion !== 3)
      throw new Error('当前云居数据版本不支持编辑。')
    return api<Home>('apps/home-screen', {
      method: 'PUT',
      body: { schemaVersion: 3, mutationId: crypto.randomUUID(), baseRevision: home.revision, configuration: pruneHome(configuration) },
    })
  }
  async function recordLaunch(appId: string) {
    const uid = user.value?.id
    if (!uid)
      return
    try {
      const home = await read()
      if (uid !== user.value?.id)
        return
      const layout = home.configuration
      layout.recentApps = [{ appId, usedAt: Date.now() }, ...layout.recentApps.filter(item => item.appId !== appId)].slice(0, 100)
      await write(home, layout)
    }
    catch {
      // Launch is independent of history sync. Never overwrite a newer layout after a conflict.
    }
  }
  return { read, write, recordLaunch }
}
