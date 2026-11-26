import type {
  NetworkMonitorActivityPage,
  NetworkMonitorApi,
  NetworkMonitorState
} from '../../../../../shared/network-monitor/network-monitor-types'
import { callRuntimeResult } from '../../runtime/client/web-runtime-calls'

export function createWebNetworkMonitorApi(): NetworkMonitorApi {
  return {
    getState: () => callRuntimeResult<NetworkMonitorState>('networkMonitor.getState'),
    configure: (input) => callRuntimeResult<NetworkMonitorState>('networkMonitor.configure', input),
    listActivity: (input) =>
      callRuntimeResult<NetworkMonitorActivityPage>('networkMonitor.listActivity', input),
    clearActivity: () => callRuntimeResult<{ epoch: string }>('networkMonitor.clearActivity')
  }
}
