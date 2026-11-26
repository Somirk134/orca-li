import { randomUUID } from 'node:crypto'
import { watch, type FSWatcher } from 'node:fs'
import { stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type {
  NetworkMonitorService,
  NetworkMonitorState
} from '../../../shared/network-monitor/network-monitor-types'
import { createNetworkMonitorService } from '../../network-monitor/network-monitor-service'
import {
  createProcessNetworkProxy,
  type ProcessNetworkProxy
} from '../../network-monitor/proxy/process-network-proxy'
import type { DaemonNetworkMonitorRoute } from '../protocol/daemon-network-monitor-protocol'
import { verifiedNetworkMonitorProfileDirectory } from './network-monitor-profile-scope'

const MAX_PROFILES = 64
const MAX_ROUTES_PER_PROFILE = 1024
const PROXY_ENV = /^(?:https?|all|no)_proxy$/iu

type Route = { release(): void; upstream: Record<string, string>; proxyUrl?: string }
type Profile = {
  monitor: NetworkMonitorService
  proxy: ProcessNetworkProxy
  watchers: FSWatcher[]
  routes: Map<string, Route>
  failed: boolean
}

export class DaemonNetworkMonitorRegistry {
  private readonly profiles = new Map<string, Promise<Profile>>()
  private closed = false
  private routeCount = 0

  constructor(
    private readonly userDataPath: string,
    private readonly onRoutesChanged: () => void = () => {}
  ) {}

  hasRoutes(): boolean {
    return this.routeCount > 0
  }

  private releaseProfileRoutes(profile: Profile): void {
    const count = profile.routes.size
    for (const route of profile.routes.values()) {
      route.release()
    }
    profile.routes.clear()
    this.routeCount -= count
    if (count > 0) {
      this.onRoutesChanged()
    }
  }

  private async profile(profileId: string): Promise<Profile> {
    if (this.closed) {
      throw new Error('Process network monitoring is unavailable.')
    }
    const cached = this.profiles.get(profileId)
    if (cached) {
      const profile = await cached
      if (!profile.failed) {
        return profile
      }
      if (this.profiles.get(profileId) === cached) {
        this.profiles.delete(profileId)
      }
      return this.profile(profileId)
    }
    if (this.profiles.size >= MAX_PROFILES) {
      throw new Error('Too many network monitoring profiles.')
    }
    const loading = this.openProfile(profileId)
    this.profiles.set(profileId, loading)
    try {
      return await loading
    } catch (error) {
      if (this.profiles.get(profileId) === loading) {
        this.profiles.delete(profileId)
      }
      throw error
    }
  }

  private async openProfile(profileId: string): Promise<Profile> {
    const directory = await verifiedNetworkMonitorProfileDirectory(this.userDataPath, profileId)
    const identity = await stat(directory)
    const monitor = createNetworkMonitorService({
      configPath: join(directory, 'network-monitor.json')
    })
    const proxy = createProcessNetworkProxy({ monitor })
    let profile: Profile | undefined
    const watchers: FSWatcher[] = []
    const fail = (): void => {
      if (profile) {
        profile.failed = true
        this.releaseProfileRoutes(profile)
      }
      for (const watcher of watchers) {
        watcher.close()
      }
      void proxy.close().catch(() => {})
    }
    const reload = (): void => {
      void this.reload(profileId).catch(fail)
    }
    try {
      const policyWatcher = watch(directory, { persistent: false }, (_event, filename) => {
        if (filename === null || filename.toString() === 'network-monitor.json') {
          reload()
        }
      })
      watchers.push(policyWatcher)
      const directoryWatcher = watch(
        dirname(directory),
        { persistent: false },
        (_event, filename) => {
          if (filename === null || filename.toString() === profileId) {
            void (async () => {
              await verifiedNetworkMonitorProfileDirectory(this.userDataPath, profileId)
              const current = await stat(directory)
              if (identity.dev !== current.dev || identity.ino !== current.ino) {
                fail()
              }
            })().catch(fail)
          }
        }
      )
      watchers.push(directoryWatcher)
      for (const watcher of watchers) {
        watcher.on('error', fail)
      }
      profile = { monitor, proxy, watchers, routes: new Map(), failed: false }
      await monitor.ready
      await proxy.start()
      if (this.closed || profile.failed) {
        throw new Error('Process network monitoring is unavailable.')
      }
      return profile
    } catch (error) {
      for (const watcher of watchers) {
        watcher.close()
      }
      await proxy.close()
      throw error
    }
  }

  async state(profileId: string): Promise<NetworkMonitorState> {
    return (await this.profile(profileId)).monitor.getState()
  }

  async reload(profileId: string): Promise<NetworkMonitorState> {
    await verifiedNetworkMonitorProfileDirectory(this.userDataPath, profileId)
    const profile = await this.profile(profileId)
    const state = await profile.monitor.reload()
    await profile.proxy.refreshPolicy()
    return state
  }

  async listActivity(profileId: string, input: { limit?: number } = {}) {
    return (await this.profile(profileId)).monitor.listActivity(input)
  }

  async clearActivity(profileId: string) {
    return (await this.profile(profileId)).monitor.clearActivity()
  }

  async registerRoute(input: {
    profileId: string
    environment: Record<string, string>
    source: 'terminal' | 'agent'
    sessionId?: string
  }): Promise<DaemonNetworkMonitorRoute> {
    const profile = await this.profile(input.profileId)
    const state = await this.reload(input.profileId)
    if (state.status !== 'ready') {
      throw new Error('Process network monitoring settings are unavailable.')
    }
    const environment = await this.restoreUpstream(input.environment)
    if (this.closed || profile.failed) {
      throw new Error('Process network monitoring is unavailable.')
    }
    if (profile.routes.size >= MAX_ROUTES_PER_PROFILE) {
      throw new Error('Too many monitored processes. Close unused terminals and try again.')
    }
    const route = profile.proxy.registerRoute({ ...input, environment })
    const routeId = randomUUID()
    profile.routes.set(routeId, {
      release: route.release,
      upstream: Object.fromEntries(
        Object.entries(environment).filter(([key]) => PROXY_ENV.test(key))
      ),
      proxyUrl: route.environment.HTTP_PROXY
    })
    this.routeCount += 1
    this.onRoutesChanged()
    return { routeId, environment: route.environment }
  }

  private async restoreUpstream(input: Record<string, string>): Promise<Record<string, string>> {
    const environment = { ...input }
    const inherited = Object.entries(environment).find(([key]) =>
      /^(?:https?|all)_proxy$/iu.test(key)
    )?.[1]
    if (!inherited) {
      return environment
    }
    for (const result of await Promise.allSettled(this.profiles.values())) {
      if (result.status === 'fulfilled') {
        const source = [...result.value.routes.values()].find(
          (route) => route.proxyUrl === inherited
        )
        if (source) {
          for (const key of Object.keys(environment)) {
            if (PROXY_ENV.test(key)) {
              delete environment[key]
            }
          }
          return { ...environment, ...source.upstream }
        }
      }
    }
    let url: URL
    try {
      url = new URL(inherited)
    } catch {
      return environment
    }
    if (
      url.hostname === '127.0.0.1' &&
      url.username === 'orca' &&
      /^[a-f0-9]{64}$/u.test(url.password)
    ) {
      throw new Error('Inherited process network proxy is unavailable. Start a new terminal.')
    }
    return environment
  }

  async releaseRoute(profileId: string, routeId: string): Promise<void> {
    const loading = this.profiles.get(profileId)
    if (!loading) {
      return
    }
    const profile = await loading
    profile.routes.get(routeId)?.release()
    if (profile.routes.delete(routeId)) {
      this.routeCount -= 1
      this.onRoutesChanged()
    }
  }

  async close(): Promise<void> {
    this.closed = true
    const loaded = await Promise.allSettled(this.profiles.values())
    this.profiles.clear()
    await Promise.all(
      loaded.map(async (result) => {
        if (result.status === 'fulfilled') {
          for (const watcher of result.value.watchers) {
            watcher.close()
          }
          this.releaseProfileRoutes(result.value)
          await result.value.proxy.close()
        }
      })
    )
  }
}
