import { ipcMain } from 'electron'
import {
  NetworkMonitorConfigureParams,
  NetworkMonitorListActivityParams
} from '../../shared/rpc-contract/network-monitor/network-monitor-params'
import { getNetworkMonitorHostApi } from '../network-monitor/network-monitor-host-api'
import type { Store } from '../persistence/loading-store/store'
import { isTrustedUIRenderer } from './ui'

export function registerNetworkMonitorHandlers(store: Store): void {
  const service = () => {
    const profileDirectory = store.getProfileStorageDirectory()
    if (!profileDirectory) {
      throw new Error('Network monitoring is not supported on this host.')
    }
    return getNetworkMonitorHostApi(profileDirectory)
  }

  ipcMain.handle('networkMonitor:getState', (event) => {
    if (!isTrustedUIRenderer(event.sender)) {
      throw new Error('forbidden')
    }
    return service().getState()
  })
  ipcMain.handle('networkMonitor:configure', (event, input: unknown) => {
    if (!isTrustedUIRenderer(event.sender)) {
      throw new Error('forbidden')
    }
    return service().configure(NetworkMonitorConfigureParams.parse(input))
  })
  ipcMain.handle('networkMonitor:listActivity', (event, input: unknown) => {
    if (!isTrustedUIRenderer(event.sender)) {
      throw new Error('forbidden')
    }
    return service().listActivity(NetworkMonitorListActivityParams.parse(input))
  })
  ipcMain.handle('networkMonitor:clearActivity', (event) => {
    if (!isTrustedUIRenderer(event.sender)) {
      throw new Error('forbidden')
    }
    return service().clearActivity()
  })
}
