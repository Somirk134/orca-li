import type { ManagedOrcadDeploymentSummary } from '../../../shared/execution-host/managed-orcad-execution-host'
import type { RuntimeEnvironmentSource } from '../../../shared/remote-runtime/host-catalog/runtime-environments'
import type { RuntimeEnvironmentStatus } from '../../../shared/remote-runtime/host-status/runtime-host-status'
import type { RuntimeRpcResponse } from '../../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import type { SshConnectionState } from '../../../shared/remote-runtime/ssh/ssh-types'

/** Desktop sidebar view of a configured server, without contacting it. */
export type PairedServerListingEntry = {
  id: string
  name: string
  source?: RuntimeEnvironmentSource
  orcadDeployment?: ManagedOrcadDeploymentSummary | null
  pairingRevision: number
  runtimeId: string | null
  /** The desktop's own device id on that server, as pairing recorded it. */
  pairedDeviceId?: string
  /** This desktop's own WSL host, confirmed stopped: only the desktop may start it. */
  stoppedOnDesktop?: true
  /** This desktop's own WSL host, not connected here (yet unconfirmed stopped). */
  unavailableOnDesktop?: true
}

/** Bound calls and reject stale pairing/runtime identity via expected. */
export type PairedServerCallOptions = {
  signal?: AbortSignal
  timeoutMs?: number
  expected?: Pick<PairedServerListingEntry, 'pairingRevision' | 'runtimeId'>
}

export type PairedServerSource = {
  /** Last-known server statuses and SSH targets identifying their underlying hosts. */
  list: () => PairedServerListing | Promise<PairedServerListing>
  call: (
    host: { environmentId: string },
    method: string,
    params: unknown,
    options?: PairedServerCallOptions
  ) => Promise<RuntimeRpcResponse<unknown>>
  onEnvironmentRetired: (listener: (environmentId: string) => void) => () => void
  onStatusChanged: (
    listener: (contact?: { environmentId: string; inContact: boolean }) => void
  ) => () => void
  onCatalogChanged?: (listener: () => void) => () => void
  watchChanges: (
    host: { environmentId: string },
    expected: NonNullable<PairedServerCallOptions['expected']>,
    callbacks: { onChange: (change: { catalog: boolean }) => void; onClose: () => void }
  ) => PairedServerWatch | Promise<PairedServerWatch>
}

export type PairedServerWatch = {
  close: () => void
  current: () => boolean
}

export type PairedServerListing = {
  environments: PairedServerListingEntry[]
  statusByEnvironmentId: ReadonlyMap<string, RuntimeEnvironmentStatus>
  sshTargetLabels: ReadonlyMap<string, string>
  sshConnectionStates: ReadonlyMap<string, SshConnectionState>
}
