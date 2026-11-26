import { lookup } from 'node:dns'
import { connect, isIP, type Socket } from 'node:net'
import { connect as connectTls } from 'node:tls'
import type { Duplex } from 'node:stream'
import { separateElectronProxyCredentials } from '../../network/electron-proxy-credentials'
import { HttpConnectTunnelSocket } from '../../browser/network/tunnels/http-connect-tunnel-socket'
import { openExecutionRouteSocketAsDuplex } from '../../browser/network/tunnels/execution-route-socket-duplex'
import {
  browserTunnelAddressBlockReason,
  browserTunnelTargetBlockReason
} from '../../browser/network/tunnels/browser-network-tunnel-destination-policy'
import type { ProxyHandshakeSocket } from '../../browser/network/tunnels/proxy-handshake-socket'
import type { ProcessProxyRoute, ProcessProxyTarget } from './process-proxy-routes'
import { selectProcessProxyUpstream } from './process-proxy-upstream-selection'
import { AuthenticatedSocksSocket } from './process-proxy-socks-socket'

const OPEN_TIMEOUT_MS = 10_000

export type ProcessProxyConnection = {
  socket: Duplex
  path: string
  proxyAuthorization?: string
}

export async function openProcessProxyConnection(
  route: ProcessProxyRoute,
  target: ProcessProxyTarget,
  options: {
    tunnel: boolean
    listenerPort: number
    signal: AbortSignal
    trackSocket(socket: Duplex): void
  }
): Promise<ProcessProxyConnection> {
  assertNotControlTarget(target.domain, target.port)
  const proxy = selectProcessProxyUpstream(route, target)
  const encryptedTarget = target.protocol === 'https' || target.protocol === 'wss'
  if (proxy.kind === 'http' && !encryptedTarget && !options.tunnel) {
    const endpoint = proxyEndpoint(proxy.url, proxy.url.protocol === 'https:' ? 443 : 80)
    let socket: Duplex = await openSocket(endpoint.host, endpoint.port, options)
    if (proxy.url.protocol === 'https:') {
      socket = await encryptSocket(socket, endpoint.host, options)
    }
    const { credentials } = separateElectronProxyCredentials(proxy.url.toString())
    const url = new URL(target.url)
    url.protocol = 'http:'
    assertOpen(socket, options.signal)
    return {
      socket,
      path: url.toString(),
      ...(credentials
        ? {
            proxyAuthorization: `Basic ${Buffer.from(`${credentials.username}:${credentials.password}`).toString('base64')}`
          }
        : {})
    }
  }
  let socket: Duplex
  if (proxy.kind === 'direct') {
    socket = await openSocket(target.domain, target.port, options)
  } else if (proxy.kind === 'http') {
    const endpoint = proxyEndpoint(proxy.url, proxy.url.protocol === 'https:' ? 443 : 80)
    socket = await openHandshakeSocket(
      new HttpConnectTunnelSocket(proxy.url, { host: target.domain, port: target.port }, (signal) =>
        openSocket(endpoint.host, endpoint.port, {
          ...options,
          signal: AbortSignal.any([options.signal, signal])
        })
      ),
      options.signal
    )
  } else if (proxy.kind === 'socks5') {
    const endpoint = proxyEndpoint(proxy.url, 1080)
    socket = await openHandshakeSocket(
      new AuthenticatedSocksSocket(proxy.url, target, (signal) =>
        openSocket(endpoint.host, endpoint.port, {
          ...options,
          signal: AbortSignal.any([options.signal, signal])
        })
      ),
      options.signal
    )
  } else {
    throw new Error('Unsupported upstream proxy')
  }
  options.trackSocket(socket)
  assertOpen(socket, options.signal)
  if (encryptedTarget && !options.tunnel) {
    socket = await encryptSocket(socket, target.domain, options)
  }
  return { socket, path: `${target.url.pathname}${target.url.search}` }
}

function assertOpen(socket: Duplex, signal: AbortSignal): void {
  if (signal.aborted || socket.destroyed) {
    socket.destroy()
    throw new Error('Proxy connection cancelled')
  }
}

function openHandshakeSocket(socket: ProxyHandshakeSocket, signal: AbortSignal): Promise<Duplex> {
  const opening = openExecutionRouteSocketAsDuplex(socket)
  const abort = (): void => {
    socket.destroy()
  }
  signal.addEventListener('abort', abort, { once: true })
  socket.once('close', () => signal.removeEventListener('abort', abort))
  if (signal.aborted) {
    abort()
  }
  return opening
}

function proxyEndpoint(url: URL, fallbackPort: number): { host: string; port: number } {
  return {
    host: url.hostname.replace(/^\[|\]$/gu, ''),
    port: Number(url.port) || fallbackPort
  }
}

function assertNotControlTarget(host: string, port: number): void {
  if (browserTunnelTargetBlockReason(host, port) === 'orca_listener') {
    throw new Error('Proxy control destination refused')
  }
}

function openSocket(
  host: string,
  port: number,
  options: { listenerPort: number; signal: AbortSignal; trackSocket(socket: Duplex): void }
): Promise<Socket> {
  assertNotControlTarget(host, port)
  if (options.signal.aborted) {
    return Promise.reject(new Error('Proxy connection cancelled'))
  }
  return new Promise((resolve, reject) => {
    const socket = connect({
      host,
      port,
      allowHalfOpen: true,
      lookup: (hostname, lookupOptions, callback) => {
        lookup(hostname, { ...lookupOptions, all: true }, (error, addresses) => {
          if (error) {
            callback(error, lookupOptions.all ? [] : '')
            return
          }
          const allowed = addresses.filter(
            (entry) => browserTunnelAddressBlockReason(entry.address, port) !== 'orca_listener'
          )
          if (allowed.length === 0) {
            callback(new Error('Proxy control destination refused'), lookupOptions.all ? [] : '')
          } else if (lookupOptions.all) {
            callback(null, allowed)
          } else {
            callback(null, allowed[0]!.address, allowed[0]!.family)
          }
        })
      }
    })
    options.trackSocket(socket)
    const abort = (): void => {
      socket.destroy(new Error('Proxy connection cancelled'))
    }
    const timeout = setTimeout(
      () => socket.destroy(new Error('Proxy connection timed out')),
      OPEN_TIMEOUT_MS
    )
    const cleanup = (): void => {
      clearTimeout(timeout)
      options.signal.removeEventListener('abort', abort)
    }
    options.signal.addEventListener('abort', abort, { once: true })
    socket.once('error', reject)
    socket.once('close', cleanup)
    socket.once('connect', () => {
      clearTimeout(timeout)
      resolve(socket)
    })
  })
}

function encryptSocket(
  socket: Duplex,
  host: string,
  options: { signal: AbortSignal; trackSocket(socket: Duplex): void }
): Promise<Duplex> {
  const { signal } = options
  assertOpen(socket, signal)
  return new Promise((resolve, reject) => {
    const encrypted = connectTls({ socket, host, ...(isIP(host) ? {} : { servername: host }) })
    options.trackSocket(encrypted)
    const abort = (): void => {
      encrypted.destroy(new Error('Proxy connection cancelled'))
    }
    const timeout = setTimeout(
      () => encrypted.destroy(new Error('Proxy TLS timed out')),
      OPEN_TIMEOUT_MS
    )
    signal.addEventListener('abort', abort, { once: true })
    encrypted.once('error', reject)
    encrypted.once('close', () => {
      clearTimeout(timeout)
      signal.removeEventListener('abort', abort)
    })
    encrypted.once('secureConnect', () => {
      clearTimeout(timeout)
      resolve(encrypted)
    })
    if (signal.aborted) {
      abort()
    }
  })
}
