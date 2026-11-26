import type { NetworkMonitorActivityPage } from '../../../shared/network-monitor/network-monitor-types'

export const NETWORK_MONITOR_PROFILE_ENV = 'ORCA_NETWORK_MONITOR_PROFILE_ID'
export const NETWORK_MONITOR_ROUTE_ENV = 'ORCA_NETWORK_MONITOR_ROUTE_ID'
export const NETWORK_MONITOR_PROXY_ENV_NAMES = [
  'HTTP_PROXY',
  'http_proxy',
  'HTTPS_PROXY',
  'https_proxy',
  'ALL_PROXY',
  'all_proxy',
  'NO_PROXY',
  'no_proxy',
  'NODE_USE_ENV_PROXY'
] as const

export type DaemonNetworkMonitorStatus = 'ready' | 'unavailable'

export type DaemonNetworkMonitorRequest =
  | {
      id: string
      type: 'getNetworkMonitor' | 'reloadNetworkMonitor' | 'clearNetworkMonitorActivity'
      payload: { profileId: string }
    }
  | {
      id: string
      type: 'listNetworkMonitorActivity'
      payload: { profileId: string; limit?: number }
    }
  | {
      id: string
      type: 'registerNetworkMonitorRoute'
      payload: {
        profileId: string
        environment: Record<string, string>
        source: 'terminal' | 'agent'
        sessionId?: string
      }
    }
  | {
      id: string
      type: 'releaseNetworkMonitorRoute'
      payload: { profileId: string; routeId: string }
    }

export type DaemonNetworkMonitorResult = {
  status: DaemonNetworkMonitorStatus
  page?: NetworkMonitorActivityPage
  epoch?: string
}

export type DaemonNetworkMonitorRoute = {
  routeId: string
  environment: Record<string, string>
}
