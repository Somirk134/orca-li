import { ipcRenderer } from 'electron'
import type { RuntimePairingReach } from '../../../shared/remote-runtime/pairing/runtime-pairing-reach'
import type { PreloadApi } from '../../api-types'

export const runtimePairingApi = {
  listNetworkInterfaces: () => ipcRenderer.invoke('runtimePairing:listNetworkInterfaces'),
  getRuntimePairingUrl: (args?: {
    address?: string
    rotate?: boolean
    // Gate host-wide exposure on the chosen reach: a loopback address may front an SSH tunnel.
    reach?: RuntimePairingReach
  }): Promise<
    | { available: false; reason?: 'network_exposure_failed'; guidance?: string }
    | {
        available: true
        pairingUrl: string
        webClientUrl: string | null
        endpoint: string
        deviceId: string
        expiresAt: number | null
      }
  > => ipcRenderer.invoke('runtimePairing:getRuntimePairingUrl', args),

  revokeDevice: (args: { deviceId: string }): Promise<{ revoked: boolean }> =>
    ipcRenderer.invoke('runtimePairing:revokeDevice', args),
  listRuntimeAccessGrants: () => ipcRenderer.invoke('runtimePairing:listRuntimeAccessGrants'),
  revokeRuntimeAccess: (args: { deviceId: string }): Promise<{ revoked: boolean }> =>
    ipcRenderer.invoke('runtimePairing:revokeRuntimeAccess', args),
  onDevicesChanged: (callback: () => void): (() => void) => {
    const listener = () => callback()
    ipcRenderer.on('runtimePairing:devicesChanged', listener)
    return () => ipcRenderer.removeListener('runtimePairing:devicesChanged', listener)
  }
} satisfies PreloadApi['runtimePairing']
