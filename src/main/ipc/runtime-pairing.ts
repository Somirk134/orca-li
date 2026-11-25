import { usesLegacyE2EE } from '../runtime/rpc/server/pairing/device-sighting'
import { ipcMain } from 'electron'
import type { RuntimeAccessGrant } from '../../shared/remote-runtime/host-catalog/runtime-access-grants'
import type { RuntimePairingReach } from '../../shared/remote-runtime/pairing/runtime-pairing-reach'
import { isPairedMobileDevice, type DeviceEntry } from '../runtime/rpc/server/pairing/device-entry'
import { requestRuntimePairingOffer } from '../runtime/rpc/server/pairing/pairing-offer-requests'
import {
  getPairingNetworkInterfaces,
  type DefaultRouteInterfaceLookup,
  type NetworkInterface
} from '../runtime/rpc/server/pairing/network/pairing-network-interfaces'
import type { OrcaRuntimeRpcServer } from '../runtime/rpc/server/runtime-rpc'
import { usesOlderPairingMethod } from '../runtime/rpc/server/pairing/pairing-ticket-exchange'
import { RUNTIME_PAIRING_OFFER_TTL_MS } from '../runtime/rpc/server/pairing/pairing-offer-expiry'
import { getWindowsDefaultRouteInterfaceNames } from '../runtime/rpc/server/pairing/network/windows-default-route-interfaces'

function toRuntimeAccessGrant(
  device: DeviceEntry,
  devices: readonly DeviceEntry[]
): RuntimeAccessGrant {
  return {
    deviceId: device.deviceId,
    scope: device.scope,
    name: device.name,
    createdAt: device.pairedAt,
    lastSeenAt: device.lastSeenAt > 0 ? device.lastSeenAt : null,
    usesLegacyEncryption: usesLegacyE2EE(device),
    ...(usesOlderPairingMethod(device, devices) ? { olderPairingMethod: true as const } : {})
  }
}

export type RuntimePairingHandlerDependencies = {
  getDefaultRouteInterfaceNames?: DefaultRouteInterfaceLookup
}

export function registerRuntimePairingHandlers(
  rpcServer: OrcaRuntimeRpcServer,
  dependencies: RuntimePairingHandlerDependencies = {}
): void {
  const getDefaultRouteInterfaceNames =
    dependencies.getDefaultRouteInterfaceNames ?? getWindowsDefaultRouteInterfaceNames
  ipcMain.handle(
    'runtimePairing:listNetworkInterfaces',
    async (): Promise<{ interfaces: NetworkInterface[] }> => ({
      interfaces: await getPairingNetworkInterfaces(
        rpcServer.getNetworkExposureBindHost(),
        getDefaultRouteInterfaceNames
      )
    })
  )

  ipcMain.handle(
    'runtimePairing:getRuntimePairingUrl',
    async (_event, args?: { address?: string; rotate?: boolean; reach?: RuntimePairingReach }) => {
      const offer = await requestRuntimePairingOffer(
        rpcServer,
        {
          address: args?.address,
          rotate: args?.rotate,
          reach: args?.reach,
          offerTtlMs: RUNTIME_PAIRING_OFFER_TTL_MS
        },
        getDefaultRouteInterfaceNames
      )
      if (!offer.available) {
        // Preserve actionable widening failure guidance rather than generic unavailability.
        return offer.reason === 'network_exposure_failed'
          ? { available: false as const, reason: offer.reason, guidance: offer.guidance }
          : { available: false as const }
      }

      return {
        available: true as const,
        pairingUrl: offer.pairingUrl,
        webClientUrl: offer.webClientUrl,
        endpoint: offer.endpoint,
        deviceId: offer.deviceId,
        expiresAt: offer.offerExpiresAt
      }
    }
  )

  ipcMain.handle('runtimePairing:listRuntimeAccessGrants', () => {
    const registry = rpcServer.getDeviceRegistry()
    if (!registry) {
      return { grants: [] }
    }
    // Runtime links are bearer credentials immediately, so unconnected grants must remain revocable.
    const all = registry.listDevices({ fresh: true })
    return {
      grants: all
        .filter((d) => d.scope === 'runtime' || isPairedMobileDevice(d))
        .sort((a, b) => b.pairedAt - a.pairedAt)
        .map((d) => toRuntimeAccessGrant(d, all))
    }
  })

  ipcMain.handle('runtimePairing:revokeDevice', async (_event, args: { deviceId: string }) => {
    const registry = rpcServer.getDeviceRegistry()
    if (!registry) {
      return { revoked: false }
    }
    return { revoked: await rpcServer.revokeMobileDevice(args.deviceId) }
  })

  ipcMain.handle('runtimePairing:revokeRuntimeAccess', (_event, args: { deviceId: string }) => {
    const registry = rpcServer.getDeviceRegistry()
    if (!registry) {
      return { revoked: false }
    }
    return { revoked: rpcServer.revokeRuntimeAccess(args.deviceId) }
  })
}
