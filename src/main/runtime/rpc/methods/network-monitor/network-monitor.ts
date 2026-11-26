import {
  NetworkMonitorConfigureParams,
  NetworkMonitorListActivityParams
} from '../../../../../shared/rpc-contract/network-monitor/network-monitor-params'
import { getNetworkMonitorHostApi } from '../../../../network-monitor/network-monitor-host-api'
import type { RuntimeStore } from '../../../construction/runtime-store-contract'
import { defineMethod } from '../../core'

function getRuntimeNetworkMonitorService(store: RuntimeStore) {
  const profileDirectory = store.getProfileStorageDirectory?.()
  if (!profileDirectory) {
    throw new Error('Network monitoring is not supported on this host.')
  }
  return getNetworkMonitorHostApi(profileDirectory)
}

export const NETWORK_MONITOR_METHODS = [
  defineMethod({
    name: 'networkMonitor.getState',
    permission: 'host-admin',
    params: null,
    handler: async (_, { runtime }) =>
      getRuntimeNetworkMonitorService(runtime.requireStore()).getState()
  }),
  defineMethod({
    name: 'networkMonitor.configure',
    permission: 'host-admin',
    params: NetworkMonitorConfigureParams,
    handler: async (input, { runtime }) =>
      getRuntimeNetworkMonitorService(runtime.requireStore()).configure(input)
  }),
  defineMethod({
    name: 'networkMonitor.listActivity',
    permission: 'host-admin',
    params: NetworkMonitorListActivityParams,
    handler: async (input, { runtime }) =>
      getRuntimeNetworkMonitorService(runtime.requireStore()).listActivity(input)
  }),
  defineMethod({
    name: 'networkMonitor.clearActivity',
    permission: 'host-admin',
    params: null,
    handler: async (_, { runtime }) =>
      getRuntimeNetworkMonitorService(runtime.requireStore()).clearActivity()
  })
] as const
