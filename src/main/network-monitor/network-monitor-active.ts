import type {
  NetworkMonitorEvaluation,
  NetworkMonitorService,
  NetworkMonitorSource
} from '../../shared/network-monitor/network-monitor-types'
import { parseNetworkMonitorDestination } from '../../shared/network-monitor/network-monitor-rules'
import { getNetworkMonitorService } from './network-monitor-service'

let active: NetworkMonitorService | null = null
let unsubscribe: (() => void) | undefined
const listeners = new Set<() => void>()

function notify(): void {
  for (const listener of listeners) {
    try {
      listener()
    } catch {
      console.warn('[network-monitor] request gate refresh failed')
    }
  }
}

export async function initializeActiveNetworkMonitor(profileDirectory: string): Promise<void> {
  unsubscribe?.()
  const service = getNetworkMonitorService(profileDirectory)
  active = service
  unsubscribe = service.subscribe(notify)
  notify()
  await service.ready
}

export function getActiveNetworkMonitor(): NetworkMonitorService | null {
  return active
}

export function shouldMonitorNetworkRequests(): boolean {
  return active?.shouldIntercept() ?? true
}

export function evaluateNetworkRequest(
  url: string,
  source: NetworkMonitorSource
): NetworkMonitorEvaluation | null {
  if (active) {
    return active.evaluate(url, source)
  }
  try {
    return parseNetworkMonitorDestination(url) ? { decision: 'unavailable' } : null
  } catch {
    return { decision: 'unavailable' }
  }
}

export function onNetworkMonitorChanged(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
