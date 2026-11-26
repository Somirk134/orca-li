import type { Duplex } from 'node:stream'
import type { NetworkMonitorService } from '../../../shared/network-monitor/network-monitor-types'
import type { ActiveTransfer } from './process-proxy-forwarder'
import type { ProcessProxyRoute, ProcessProxyTarget } from './process-proxy-routes'

export function createProcessProxyTransfer(options: {
  monitor: NetworkMonitorService
  route: ProcessProxyRoute
  target: ProcessProxyTarget
  client: Duplex
  activityId?: number
  refreshPolicy(): Promise<void>
  onClosed(): void
}): ActiveTransfer {
  const { monitor, route, target, client, activityId } = options
  const controller = new AbortController()
  const sockets = new Map<Duplex, Promise<void>>()
  let bytesSent = 0
  let bytesReceived = 0
  const record = (): void => {
    if (activityId !== undefined) {
      monitor.recordTransfer(activityId, {
        bytesSent,
        bytesReceived,
        connectionState: transfer.closed ? 'closed' : 'open'
      })
    }
  }
  const trackSocket = (socket: Duplex): void => {
    if (!sockets.has(socket)) {
      sockets.set(
        socket,
        socket.closed ? Promise.resolve() : new Promise((resolve) => socket.once('close', resolve))
      )
    }
    if (transfer.closed) {
      socket.destroy()
    }
  }
  const finish = (destroyClient: boolean): void => {
    if (transfer.closed) {
      if (destroyClient) {
        client.destroy()
      }
      return
    }
    transfer.closed = true
    options.onClosed()
    controller.abort()
    for (const socket of sockets.keys()) {
      if (socket !== client || destroyClient) {
        socket.destroy()
      }
    }
    record()
  }
  const transfer: ActiveTransfer = {
    route,
    target,
    signal: controller.signal,
    closed: false,
    sent: (bytes) => {
      bytesSent += bytes
      record()
    },
    received: (bytes) => {
      bytesReceived += bytes
      record()
    },
    trackSocket,
    attach: async (opened) => {
      trackSocket(opened)
      if (!transfer.closed) {
        await options.refreshPolicy()
      }
    },
    finish: () => finish(false),
    close: () => finish(true),
    whenClosed: async () => {
      await Promise.all(sockets.values())
    }
  }
  trackSocket(client)
  client.once('close', () => transfer.close())
  client.once('error', () => transfer.close())
  record()
  return transfer
}
