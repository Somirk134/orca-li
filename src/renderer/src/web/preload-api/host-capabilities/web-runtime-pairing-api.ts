import type { PreloadApi } from '../../../../../preload/api-types'
import { noopUnsubscribe } from '../web-storage'

export function createWebRuntimePairingApi(): Partial<PreloadApi> {
  return {
    runtimePairing: {
      listNetworkInterfaces: () => Promise.resolve({ interfaces: [] }),
      getRuntimePairingUrl: () => Promise.resolve({ available: false }),
      revokeDevice: () => Promise.resolve({ revoked: false }),
      listRuntimeAccessGrants: () => Promise.resolve({ grants: [] }),
      revokeRuntimeAccess: () => Promise.resolve({ revoked: false }),
      onDevicesChanged: () => noopUnsubscribe
    }
  }
}
