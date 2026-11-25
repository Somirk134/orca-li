import type { RelayDeviceBinding } from './pairing/relay-revoke-outbox'
import type { DeviceEntry, DeviceOrcaAccount, PairedDeviceTypist } from './pairing/device-entry'
import type { DeviceSelfRpcContext } from '../core'
import { pairedDeviceTypistOf } from './pairing/paired-device-typist'
import { RuntimeRpcRequestAdmission } from './runtime-rpc-request-admission'
import { settleRemovedPairedClient } from '../../orchestration/federation/client-asks/client-ask-queue'

// Revoke legacy phone and current runtime grants through the same durable descendant cleanup.
export class RuntimeRpcPairedDevices extends RuntimeRpcRequestAdmission {
  async revokeMobileDevice(deviceId: string): Promise<boolean> {
    const device = this.deviceRegistry?.getDevice(deviceId)
    const revoked = device?.scope === 'mobile' && this.revokeDevicesNow([device])
    return revoked
  }

  revokeRuntimeAccess(deviceId: string): boolean {
    const device = this.deviceRegistry?.getDevice(deviceId)
    return device?.scope === 'runtime' && this.revokeDevicesNow([device])
  }

  private revokeDevicesNow(roots: readonly DeviceEntry[]): boolean {
    const registry = this.deviceRegistry
    if (!registry) {
      return false
    }
    // Saves adopt disk deletions, so capture every descendant's cleanup facts before the first write.
    const paired = registry.listDevices()
    const plan: DeviceEntry[] = []
    const visited = new Set<string>()
    const visit = (device: DeviceEntry): void => {
      if (visited.has(device.deviceId)) {
        return
      }
      visited.add(device.deviceId)
      for (const child of paired) {
        if (
          child.parentDeviceId === device.deviceId ||
          child.forkedFrom === device.deviceId ||
          child.createdByDeviceId === device.deviceId
        ) {
          visit(child)
        }
      }
      plan.push(device)
    }
    roots.forEach(visit)
    for (const device of plan) {
      const { deviceId } = device
      // Keep ancestors until child cleanup is durable so retry can rediscover them.
      if (device.scope === 'mobile') {
        if (device.relayBinding && !this.queueRelayDeviceRevoke(device.relayBinding)) {
          return false
        }
        this.queuePushUnregister(deviceId, device.pushRegistration?.registrationId)
      }
      registry.removeDevice(deviceId)
      this.runtime.forgetClientNavigationState(deviceId)
      if (device.scope === 'runtime') {
        // Asks this Orca's agents sent that computer under this pairing will not be answered.
        settleRemovedPairedClient(this.runtime, device)
      }
      this.mobileSocketWiring?.terminateDeviceConnections(deviceId)
    }
    return true
  }

  /** Who typed a paired device's message; see `pairedDeviceTypistOf`. */
  pairedDeviceTypist(
    deviceId: string,
    connectionClaim?: DeviceOrcaAccount | null
  ): PairedDeviceTypist | null {
    const registry = this.deviceRegistry
    return registry
      ? pairedDeviceTypistOf(
          deviceId,
          (id) => registry.getDevice(id),
          connectionClaim ?? null,
          (ownerId, instance) => this.declaredDesktopClients.accountOfInstance(ownerId, instance)
        )
      : null
  }

  /** A desktop socket's account claim: on its row (Slack naming) and the socket (who typed what). */
  protected desktopAccountSelf(
    device: Pick<DeviceEntry, 'deviceId' | 'scope'>,
    connectionId: string
  ): Pick<DeviceSelfRpcContext, 'declareOrcaAccount' | 'orcaAccount' | 'clientInstanceId'> {
    return {
      declareOrcaAccount: (account, clientInstanceId) => {
        this.deviceRegistry?.setOrcaAccount(device.deviceId, account)
        if (device.scope === 'runtime') {
          this.declaredDesktopClients.declareAccount(connectionId, {
            deviceId: device.deviceId,
            account,
            ...(clientInstanceId ? { clientInstanceId } : {})
          })
        }
      },
      orcaAccount: () => this.declaredDesktopClients.accountOf(connectionId),
      clientInstanceId: () => this.declaredDesktopClients.instanceOf(connectionId)
    }
  }

  /** Best-effort: a failed enqueue must never block the revoke the user asked for. */
  protected queuePushUnregister(deviceId: string, registrationId: string | undefined): void {
    if (!registrationId) {
      return
    }
    try {
      this.pushUnregisterOutbox.enqueue({ registrationId, deviceId })
    } catch (error) {
      console.error('[runtime] Failed to persist a push token cleanup:', error)
    }
  }

  protected queueRelayDeviceRevoke(binding: RelayDeviceBinding): boolean {
    try {
      this.relayRevokeOutbox.enqueue(binding)
    } catch (error) {
      console.error('[runtime] Failed to persist Relay device cleanup:', error)
      return false
    }
    return true
  }
}
