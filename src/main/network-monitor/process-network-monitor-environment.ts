import { basename, dirname, join, resolve } from 'node:path'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import type { NetworkMonitorActivityPage } from '../../shared/network-monitor/network-monitor-types'
import { getProviderProcessHostClient } from '../daemon/providers/lifecycle/daemon-provider-state'
import type { DaemonClient } from '../daemon/transport/client/daemon-client'
import {
  NETWORK_MONITOR_PROFILE_ENV,
  NETWORK_MONITOR_ROUTE_ENV,
  type DaemonNetworkMonitorResult,
  type DaemonNetworkMonitorRoute
} from '../daemon/protocol/daemon-network-monitor-protocol'
import { networkMonitorProfileDirectory } from '../daemon/network-monitor/network-monitor-profile-scope'
import { getNetworkMonitorService } from './network-monitor-service'
import { installProcessNetworkMonitorRouteReleaser } from './process-network-monitor-route-release'

installProcessNetworkMonitorRouteReleaser((profileId, routeId) => {
  const client = getProviderProcessHostClient()
  return () => {
    void client?.request('releaseNetworkMonitorRoute', { profileId, routeId }).catch(() => {})
  }
})

export type ProcessNetworkMonitorStatus = 'ready' | 'not-started' | 'unsupported' | 'unavailable'

export function profileIdForProcessNetworkMonitor(profileDirectory: string): string {
  const directory = resolve(profileDirectory)
  const userDataPath = getAppEnvironment().getPath('userData')
  const profileId = basename(directory)
  const expected = networkMonitorProfileDirectory(userDataPath, profileId)
  const key = (path: string): string => (process.platform === 'win32' ? path.toLowerCase() : path)
  if (
    key(directory) !== key(expected) ||
    key(dirname(directory)) !== key(join(resolve(userDataPath), 'profiles'))
  ) {
    throw new Error('Invalid network monitoring profile.')
  }
  return profileId
}

async function capableClient(): Promise<{
  client: DaemonClient | null
  status: ProcessNetworkMonitorStatus
}> {
  const client = getProviderProcessHostClient()
  if (!client) {
    return { client: null, status: 'not-started' }
  }
  try {
    await client.ensureConnected()
    return client.getDaemonIdentity()?.networkMonitor
      ? { client, status: 'ready' }
      : { client: null, status: 'unsupported' }
  } catch {
    return { client: null, status: 'unavailable' }
  }
}

export async function getProcessNetworkMonitorStatus(
  profileId: string
): Promise<ProcessNetworkMonitorStatus> {
  const connection = await capableClient()
  if (!connection.client) {
    return connection.status
  }
  try {
    return (
      await connection.client.request<DaemonNetworkMonitorResult>('getNetworkMonitor', {
        profileId
      })
    ).status
  } catch {
    return 'unavailable'
  }
}

async function supportedClient(): Promise<DaemonClient | null> {
  const connection = await capableClient()
  if (connection.status === 'unavailable') {
    throw new Error('Process network monitoring is unavailable. Reload the settings and try again.')
  }
  return connection.client
}

export async function syncProcessNetworkMonitor(profileId: string): Promise<void> {
  const client = await supportedClient()
  if (!client) {
    throw new Error('Process network monitoring requires an updated running terminal host.')
  }
  const result = await client.request<DaemonNetworkMonitorResult>('reloadNetworkMonitor', {
    profileId
  })
  if (result.status !== 'ready') {
    throw new Error('Process network monitoring settings are unavailable.')
  }
}

export async function listProcessNetworkMonitorActivity(
  profileId: string,
  input: { limit?: number } = {}
): Promise<NetworkMonitorActivityPage | null> {
  const client = await supportedClient()
  if (!client) {
    return null
  }
  const result = await client.request<DaemonNetworkMonitorResult>('listNetworkMonitorActivity', {
    profileId,
    ...input
  })
  if (result.status !== 'ready' || !result.page) {
    throw new Error('Process network activity is unavailable.')
  }
  return result.page
}

export async function clearProcessNetworkMonitorActivity(
  profileId: string
): Promise<{ epoch: string } | null> {
  const client = await supportedClient()
  if (!client) {
    return null
  }
  const result = await client.request<DaemonNetworkMonitorResult>('clearNetworkMonitorActivity', {
    profileId
  })
  if (result.status !== 'ready' || !result.epoch) {
    throw new Error('Process network activity could not be cleared.')
  }
  return { epoch: result.epoch }
}

export function stampProcessNetworkMonitorProfile(
  environment: Record<string, string>,
  profileDirectory: string | undefined
): Record<string, string> {
  delete environment[NETWORK_MONITOR_PROFILE_ENV]
  delete environment[NETWORK_MONITOR_ROUTE_ENV]
  if (profileDirectory) {
    environment[NETWORK_MONITOR_PROFILE_ENV] = profileIdForProcessNetworkMonitor(profileDirectory)
  }
  return environment
}

export async function prepareProcessNetworkMonitorEnvironment(input: {
  environment: Record<string, string>
  source: 'terminal' | 'agent'
  sessionId?: string
}): Promise<Record<string, string>> {
  const environment = { ...input.environment }
  const profileId = environment[NETWORK_MONITOR_PROFILE_ENV]
  delete environment[NETWORK_MONITOR_PROFILE_ENV]
  delete environment[NETWORK_MONITOR_ROUTE_ENV]
  if (!profileId) {
    return environment
  }
  const directory = networkMonitorProfileDirectory(
    getAppEnvironment().getPath('userData'),
    profileId
  )
  const state = await getNetworkMonitorService(directory).getState()
  const { client, status } = await capableClient()
  if (!client) {
    if (state.enabled || state.status !== 'ready') {
      throw new Error(
        `Process network monitoring is ${status}. Start an updated terminal host before launching this process.`
      )
    }
    return environment
  }
  const route = await client.request<DaemonNetworkMonitorRoute>('registerNetworkMonitorRoute', {
    profileId,
    ...input,
    environment
  })
  return {
    ...route.environment,
    [NETWORK_MONITOR_PROFILE_ENV]: profileId,
    [NETWORK_MONITOR_ROUTE_ENV]: route.routeId
  }
}

export async function preparePersistentPtyNetworkMonitorEnvironment(input: {
  environment: Record<string, string>
  profileDirectory: string | undefined
  isWsl?: boolean
}): Promise<Record<string, string>> {
  const environment = { ...input.environment }
  stampProcessNetworkMonitorProfile(environment, input.isWsl ? undefined : input.profileDirectory)
  const profileId = environment[NETWORK_MONITOR_PROFILE_ENV]
  if (!profileId || !input.profileDirectory) {
    return environment
  }
  const state = await getNetworkMonitorService(input.profileDirectory).getState()
  const { client, status } = await capableClient()
  if (!client) {
    delete environment[NETWORK_MONITOR_PROFILE_ENV]
    if (state.enabled || state.status !== 'ready') {
      throw new Error(
        `Process network monitoring is ${status}. Start an updated terminal host before launching this terminal.`
      )
    }
  }
  return environment
}
