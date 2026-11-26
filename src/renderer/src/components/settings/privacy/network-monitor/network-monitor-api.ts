import type { NetworkMonitorApi } from '../../../../../../shared/network-monitor/network-monitor-types'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'

export function createHostNetworkMonitorApi(owner: {
  environmentId: string
  pairingRevision: number
}): NetworkMonitorApi {
  const target = { kind: 'environment' as const, environmentId: owner.environmentId }
  const options = {
    timeoutMs: 15_000,
    expectedEnvironmentPairingRevision: owner.pairingRevision
  }
  return {
    getState: () => callRuntimeRpc(target, 'networkMonitor.getState', undefined, options),
    configure: (input) => callRuntimeRpc(target, 'networkMonitor.configure', input, options),
    listActivity: (input) => callRuntimeRpc(target, 'networkMonitor.listActivity', input, options),
    clearActivity: () => callRuntimeRpc(target, 'networkMonitor.clearActivity', undefined, options)
  }
}
