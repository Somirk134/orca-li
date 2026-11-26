import type {
  NetworkMonitorApi,
  NetworkMonitorState
} from '../../shared/network-monitor/network-monitor-types'
import { getNetworkMonitorService } from './network-monitor-service'
import {
  clearProcessNetworkMonitorActivity,
  getProcessNetworkMonitorStatus,
  listProcessNetworkMonitorActivity,
  profileIdForProcessNetworkMonitor,
  syncProcessNetworkMonitor
} from './process-network-monitor-environment'

export const PROCESS_NETWORK_MONITOR_SYNC_ERROR =
  'Network settings were saved, but the process proxy could not be synchronized. Reload settings and try again.'

export function getNetworkMonitorHostApi(profileDirectory: string): NetworkMonitorApi {
  const monitor = getNetworkMonitorService(profileDirectory)
  const profileId = profileIdForProcessNetworkMonitor(profileDirectory)
  const withProxyStatus = async (state: NetworkMonitorState): Promise<NetworkMonitorState> => ({
    ...state,
    processProxy: await getProcessNetworkMonitorStatus(profileId)
  })
  return {
    getState: async () => withProxyStatus(await monitor.getState()),
    configure: async (input) => {
      const state = await monitor.configure(input)
      try {
        const status = await getProcessNetworkMonitorStatus(profileId)
        if (status === 'unavailable') {
          throw new Error(PROCESS_NETWORK_MONITOR_SYNC_ERROR)
        }
        if (status === 'ready') {
          await syncProcessNetworkMonitor(profileId)
        }
        return { ...state, processProxy: status }
      } catch {
        throw new Error(PROCESS_NETWORK_MONITOR_SYNC_ERROR)
      }
    },
    listActivity: async (input = {}) => {
      const [local, processes] = await Promise.all([
        monitor.listActivity(input),
        listProcessNetworkMonitorActivity(profileId, input)
      ])
      return {
        epoch: `${local.epoch}.${processes?.epoch ?? 'inactive'}`,
        entries: [
          ...local.entries,
          ...(processes?.entries.map((entry) => ({ ...entry, id: -entry.id })) ?? [])
        ]
          .sort((left, right) => right.timestamp - left.timestamp || right.id - left.id)
          .slice(0, input.limit ?? 1000)
      }
    },
    clearActivity: async () => {
      const processes = await clearProcessNetworkMonitorActivity(profileId)
      const local = await monitor.clearActivity()
      return { epoch: `${local.epoch}.${processes?.epoch ?? 'inactive'}` }
    }
  }
}
