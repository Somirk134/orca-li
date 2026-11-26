import { createServer, type IncomingMessage } from 'node:http'
import type { Socket } from 'node:net'
import type { Duplex } from 'node:stream'
import { matchingNetworkMonitorRule } from '../../../shared/network-monitor/network-monitor-rules'
import type {
  NetworkMonitorService,
  NetworkMonitorState
} from '../../../shared/network-monitor/network-monitor-types'
import { reserveBrowserTunnelOrcaListenerPort } from '../../browser/network/tunnels/browser-network-tunnel-destination-policy'
import {
  createProcessProxyForwarder,
  failResponse,
  failSocket,
  type ActiveTransfer
} from './process-proxy-forwarder'
import {
  createProcessProxyRoute,
  processProxyEnvironment,
  requestProxyAuthorization,
  unwrapProcessProxyRouteInput,
  type ProcessProxyRoute,
  type ProcessProxyRouteInput,
  type ProcessProxyTarget
} from './process-proxy-routes'
import { createProcessProxyTransfer } from './process-proxy-transfer'

export type ProcessNetworkProxy = {
  start(): Promise<{ host: '127.0.0.1'; port: number }>
  registerRoute(input: ProcessProxyRouteInput): {
    environment: Record<string, string>
    release(): void
  }
  refreshPolicy(): Promise<void>
  close(): Promise<void>
}

export function createProcessNetworkProxy(options: {
  monitor: NetworkMonitorService
}): ProcessNetworkProxy {
  const { monitor } = options
  const routes = new Map<string, ProcessProxyRoute>()
  const transfers = new Set<ActiveTransfer>()
  const clients = new Set<Socket>()
  let port = 0
  let stopped = false
  let starting: Promise<{ host: '127.0.0.1'; port: number }> | null = null
  let closing: Promise<void> | null = null
  let policy: NetworkMonitorState | null = null
  let policyRefresh = Promise.resolve()
  let releaseReservation = (): void => {}

  const denied = (target: ProcessProxyTarget): boolean =>
    !policy ||
    policy.status === 'unavailable' ||
    (policy.enabled && Boolean(matchingNetworkMonitorRule(target.domain, policy.rules)))

  const refreshPolicy = (): Promise<void> => {
    const refreshed = policyRefresh.then(async () => {
      try {
        policy = await monitor.getState()
      } catch (error) {
        policy = null
        await closeDeniedTransfers()
        throw error
      }
      await closeDeniedTransfers()
    })
    policyRefresh = refreshed.catch(() => {})
    return refreshed
  }
  const closeDeniedTransfers = async (): Promise<void> => {
    const deniedTransfers = [...transfers].filter((transfer) => denied(transfer.target))
    for (const transfer of deniedTransfers) {
      transfer.close()
    }
    await Promise.all(deniedTransfers.map((transfer) => transfer.whenClosed()))
  }
  const unsubscribe = monitor.subscribe(() => {
    void refreshPolicy().catch(() => {})
  })

  const { forwardRequest, forwardTunnel, forwardUpgrade } = createProcessProxyForwarder({
    getPort: () => port,
    authenticate,
    transferFor
  })
  const server = createServer((request, response) => {
    void forwardRequest(request, response).catch(() => failResponse(response, 502))
  })
  server.maxConnections = 256
  server.headersTimeout = 10_000
  server.keepAliveTimeout = 5_000
  server.on('connection', (socket) => {
    clients.add(socket)
    socket.once('error', () => socket.destroy())
    socket.once('close', () => clients.delete(socket))
  })
  server.on('connect', (request, client, head) => {
    void forwardTunnel(request, client, head).catch(() => failSocket(client, 502))
  })
  server.on('upgrade', (request, client, head) => {
    void forwardUpgrade(request, client, head).catch(() => failSocket(client, 502))
  })
  server.on('clientError', (_error, socket) => socket.destroy())

  function authenticate(request: IncomingMessage): ProcessProxyRoute | null {
    const authorization = requestProxyAuthorization(request)
    return authorization ? (routes.get(authorization) ?? null) : null
  }

  function transferFor(
    route: ProcessProxyRoute,
    target: ProcessProxyTarget,
    client: Duplex
  ): ActiveTransfer | null {
    if (stopped || route.released) {
      return null
    }
    const evaluated = monitor.evaluate(
      target.url.toString(),
      route.source,
      route.sessionId ? { sessionId: route.sessionId } : {}
    )
    if (evaluated && evaluated.decision !== 'allowed') {
      return null
    }
    const transfer = createProcessProxyTransfer({
      monitor,
      route,
      target,
      client,
      activityId: evaluated?.activityId,
      refreshPolicy,
      onClosed: () => {
        void transfer.whenClosed().then(() => transfers.delete(transfer))
      }
    })
    transfers.add(transfer)
    return transfer
  }

  return {
    start: () => {
      if (stopped) {
        return Promise.reject(new Error('Process network proxy is closed'))
      }
      starting ??= (async () => {
        await monitor.ready
        await refreshPolicy()
        return new Promise<{ host: '127.0.0.1'; port: number }>((resolve, reject) => {
          const fail = (error: Error): void => reject(error)
          server.once('error', fail)
          server.listen(0, '127.0.0.1', () => {
            server.off('error', fail)
            const address = server.address()
            if (!address || typeof address === 'string') {
              reject(new Error('Proxy did not bind'))
              return
            }
            port = address.port
            releaseReservation = reserveBrowserTunnelOrcaListenerPort(port)
            resolve({ host: '127.0.0.1', port })
          })
        })
      })()
      return starting
    },
    registerRoute: (input) => {
      if (!port || stopped) {
        throw new Error('Process network proxy is unavailable')
      }
      const route = createProcessProxyRoute(unwrapProcessProxyRouteInput(input, routes, port))
      routes.set(route.authorization, route)
      return {
        environment: processProxyEnvironment(route, port),
        release: () => {
          route.released = true
          routes.delete(route.authorization)
          for (const transfer of transfers) {
            if (transfer.route === route) {
              transfer.close()
            }
          }
        }
      }
    },
    refreshPolicy,
    close: () => {
      closing ??= (async () => {
        stopped = true
        unsubscribe()
        for (const route of routes.values()) {
          route.released = true
        }
        routes.clear()
        const active = [...transfers]
        for (const transfer of active) {
          transfer.close()
        }
        await starting?.catch(() => {})
        for (const client of clients) {
          client.destroy()
        }
        await Promise.all(active.map((transfer) => transfer.whenClosed()))
        if (server.listening) {
          await new Promise<void>((resolve) => server.close(() => resolve()))
        }
        releaseReservation()
      })()
      return closing
    }
  }
}
