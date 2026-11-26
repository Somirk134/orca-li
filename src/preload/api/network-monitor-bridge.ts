import { ipcRenderer } from 'electron'
import type { NetworkMonitorApi } from '../../shared/network-monitor/network-monitor-types'

export const networkMonitorApi = {
  getState: () => ipcRenderer.invoke('networkMonitor:getState'),
  configure: (input) => ipcRenderer.invoke('networkMonitor:configure', input),
  listActivity: (input) => ipcRenderer.invoke('networkMonitor:listActivity', input),
  clearActivity: () => ipcRenderer.invoke('networkMonitor:clearActivity')
} satisfies NetworkMonitorApi
