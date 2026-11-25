import type { WslHostService } from './wsl-host-service'
import type { WslHostBackgroundGate } from './wsl-host-background-reach'

let instance: WslHostService | null = null

/** Null where WSL hosts cannot exist (not Windows, no e2e fake). */
export function getWslHostService(): WslHostService | null {
  return instance
}

const statusListeners = new Set<() => void>()
let stopForwardingStatuses: (() => void) | null = null

export function setWslHostService(service: WslHostService | null): void {
  stopForwardingStatuses?.()
  instance = service
  stopForwardingStatuses =
    service?.onStatusesChanged(() => {
      for (const listener of statusListeners) {
        listener()
      }
    }) ?? null
}

/** Statuses of whichever service is installed, now or later. */
export function onWslHostStatusesChanged(listener: () => void): () => void {
  statusListeners.add(listener)
  return () => statusListeners.delete(listener)
}

let backgroundGate: WslHostBackgroundGate | null = null

/** Null wherever the service is. */
export function getWslHostBackgroundGate(): WslHostBackgroundGate | null {
  return backgroundGate
}

export function setWslHostBackgroundGate(gate: WslHostBackgroundGate | null): void {
  backgroundGate = gate
}
