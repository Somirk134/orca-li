import { RemoteRuntimeClientError } from '../../../shared/remote-runtime/remote-runtime-client-error'
import type { WslHostConnector, WslHostReachability } from './wsl-host-connector-contract'
import {
  wslHostHiddenFromBackgroundMessage,
  wslHostStoppedForBackgroundMessage,
  wslHostUnavailableForBackgroundMessage,
  wslHostRunRefusal
} from './wsl-host-add-admission'
import { focusReachability } from './wsl-host-focus-reachability'
import type { WslHostDeploymentRecord } from '../../../shared/remote-runtime/host-store/wsl-host-deployment-store'
import type { WslHostStatus } from '../../../shared/remote-runtime/wsl-hosts/wsl-host-types'

export type WslHostBackgroundReach = 'hidden' | 'ready' | 'stopped' | 'unavailable'

/** Never probes or starts the distro: the desktop's own last verdict. */
export function wslHostBackgroundReach(host: {
  mayRun: boolean
  state: string | undefined
  confirmedStopped: boolean
}): WslHostBackgroundReach {
  if (!host.mayRun) {
    return 'hidden'
  }
  if (host.state === 'distro-stopped' || host.confirmedStopped) {
    return 'stopped'
  }
  return host.state === 'ready' ? 'ready' : 'unavailable'
}

export function wslHostBackgroundRefusal(
  reach: WslHostBackgroundReach,
  distro: string
): RemoteRuntimeClientError {
  return new RemoteRuntimeClientError(
    'remote_runtime_unavailable',
    reach === 'stopped'
      ? wslHostStoppedForBackgroundMessage(distro)
      : reach === 'hidden'
        ? wslHostHiddenFromBackgroundMessage(distro)
        : wslHostUnavailableForBackgroundMessage(distro)
  )
}

type GateStatus = Pick<WslHostStatus, 'environmentId' | 'state'>
type GateRecord = Pick<WslHostDeploymentRecord, 'distro' | 'environmentId' | 'pendingStop'>

/** What a background reader may reach through this desktop: a host that already runs, never a start. */
export class WslHostBackgroundGate {
  // A stop a background client's check confirmed, tied to the host's own status at the check (undefined: none
  // yet). It holds only while that status is still the host's current one.
  private readonly confirmedStops = new Map<string, GateStatus | undefined>()

  constructor(
    private readonly host: {
      statuses(): readonly GateStatus[]
      records(): readonly GateRecord[] | Promise<readonly GateRecord[]>
      connector: Pick<WslHostConnector, 'get' | 'reachability'>
      isEnabled: () => boolean
      hasServerFiles: () => boolean | Promise<boolean>
    }
  ) {}

  /** A background reader's call: serve a host that already runs, never start its distro for it. */
  async requireRunningWithoutStart(environmentId: string): Promise<void> {
    const refusal = await wslHostRunRefusal(this.host)
    const record = (await this.host.records()).find(
      (entry) => entry.environmentId === environmentId
    )
    if (refusal || !record || record.pendingStop) {
      this.confirmedStops.delete(environmentId)
      throw wslHostBackgroundRefusal('hidden', record?.distro ?? environmentId)
    }
    const before = this.statusOf(environmentId)
    // Why: no bridge in this process means nothing answers, so skip the running-list read.
    const reachability: WslHostReachability = await focusReachability(this.host.connector, record)
    if (reachability === 'available') {
      this.confirmedStops.delete(environmentId)
      return
    }
    const current = this.statusOf(environmentId)
    // Why: a read can be shared with one begun before a ready status, so it never outranks ready.
    if (reachability === 'stopped' && before?.state !== 'ready' && current === before) {
      this.confirmedStops.set(environmentId, before)
    }
    // The record was read above; only the status can have moved during the read.
    const reach = wslHostBackgroundReach({
      mayRun: true,
      state: current?.state,
      confirmedStopped: this.isConfirmedStop(environmentId, current)
    })
    throw wslHostBackgroundRefusal(reach, record.distro)
  }

  /** What a background client is told of this host; never probes or starts the distro. */
  async reach(environmentId: string): Promise<WslHostBackgroundReach> {
    return (await this.reachAll()).get(environmentId) ?? 'hidden'
  }

  /** Every host's reach from one records read, for a list poll. */
  async reachAll(): Promise<ReadonlyMap<string, WslHostBackgroundReach>> {
    const mayRun = (await wslHostRunRefusal(this.host)) === null
    const records = await this.host.records()
    const statuses = new Map(this.host.statuses().map((status) => [status.environmentId, status]))
    const reaches = new Map<string, WslHostBackgroundReach>()
    for (const record of records) {
      const status = statuses.get(record.environmentId)
      reaches.set(
        record.environmentId,
        wslHostBackgroundReach({
          mayRun: mayRun && !record.pendingStop,
          state: status?.state,
          confirmedStopped: this.isConfirmedStop(record.environmentId, status)
        })
      )
    }
    for (const environmentId of this.confirmedStops.keys()) {
      if (!reaches.has(environmentId)) {
        // Removed: its confirmation goes with it.
        this.confirmedStops.delete(environmentId)
      }
    }
    return reaches
  }

  // Identity compare: the status board hands back the very objects it stores, new ones per publish.
  private isConfirmedStop(environmentId: string, status: GateStatus | undefined): boolean {
    return (
      this.confirmedStops.has(environmentId) && this.confirmedStops.get(environmentId) === status
    )
  }

  private statusOf(environmentId: string): GateStatus | undefined {
    return this.host.statuses().find((status) => status.environmentId === environmentId)
  }
}
