import {
  request as requestHttp,
  type IncomingMessage,
  type OutgoingHttpHeaders,
  type ServerResponse
} from 'node:http'
import type { Duplex } from 'node:stream'
import { openProcessProxyConnection } from './process-proxy-upstream'
import {
  parseProcessProxyTarget,
  processProxyAuthority,
  type ProcessProxyRoute,
  type ProcessProxyTarget
} from './process-proxy-routes'

const HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade'
])

export type ActiveTransfer = {
  route: ProcessProxyRoute
  target: ProcessProxyTarget
  signal: AbortSignal
  closed: boolean
  sent(bytes: number): void
  received(bytes: number): void
  trackSocket(socket: Duplex): void
  attach(upstream: Duplex): Promise<void>
  finish(): void
  close(): void
  whenClosed(): Promise<void>
}

export function createProcessProxyForwarder(options: {
  getPort(): number
  authenticate(request: IncomingMessage): ProcessProxyRoute | null
  transferFor(
    route: ProcessProxyRoute,
    target: ProcessProxyTarget,
    client: Duplex
  ): ActiveTransfer | null
}): {
  forwardRequest(request: IncomingMessage, response: ServerResponse): Promise<void>
  forwardTunnel(request: IncomingMessage, client: Duplex, head: Buffer): Promise<void>
  forwardUpgrade(request: IncomingMessage, client: Duplex, head: Buffer): Promise<void>
} {
  const { authenticate, transferFor } = options
  async function forwardRequest(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const route = authenticate(request)
    if (!route) {
      failResponse(response, 407)
      return
    }
    let target: ProcessProxyTarget
    try {
      target = parseProcessProxyTarget(request.url, 'http')
    } catch {
      failResponse(response, 400)
      return
    }
    const transfer = transferFor(route, target, request.socket)
    if (!transfer) {
      failResponse(response, 403)
      return
    }
    request.pause()
    response.once('close', () => transfer.finish())
    request.once('aborted', () => transfer.close())
    try {
      const opened = await openProcessProxyConnection(route, target, {
        tunnel: false,
        listenerPort: options.getPort(),
        signal: transfer.signal,
        trackSocket: transfer.trackSocket
      })
      await transfer.attach(opened.socket)
      if (transfer.closed) {
        return
      }
      const headers = forwardHeaders(request.headers)
      headers.host = processProxyAuthority(target)
      headers.connection = 'close'
      if (opened.proxyAuthorization) {
        headers['proxy-authorization'] = opened.proxyAuthorization
      }
      const outbound = requestHttp({
        hostname: target.domain,
        port: target.port,
        method: request.method,
        path: opened.path,
        headers,
        createConnection: () => opened.socket
      })
      outbound.once('error', () => {
        failResponse(response, 502)
        transfer.finish()
      })
      request.once('error', () => transfer.close())
      outbound.once('response', (incoming) => {
        const responseHeaders = forwardHeaders(incoming.headers)
        responseHeaders.connection = 'close'
        response.writeHead(incoming.statusCode ?? 502, responseHeaders)
        incoming.on('data', (chunk: Buffer) => transfer.received(chunk.length))
        incoming.once('error', () => transfer.close())
        incoming.pipe(response)
      })
      request.on('data', (chunk: Buffer) => transfer.sent(chunk.length))
      request.pipe(outbound)
    } catch {
      failResponse(response, 502)
      transfer.finish()
    }
  }

  async function forwardTunnel(
    request: IncomingMessage,
    client: Duplex,
    head: Buffer
  ): Promise<void> {
    const route = authenticate(request)
    if (!route) {
      failSocket(client, 407)
      return
    }
    let target: ProcessProxyTarget
    try {
      target = parseProcessProxyTarget(request.url, 'connect')
    } catch {
      failSocket(client, 400)
      return
    }
    const transfer = transferFor(route, target, client)
    if (!transfer) {
      failSocket(client, 403)
      return
    }
    client.pause()
    try {
      const opened = await openProcessProxyConnection(route, target, {
        tunnel: true,
        listenerPort: options.getPort(),
        signal: transfer.signal,
        trackSocket: transfer.trackSocket
      })
      await transfer.attach(opened.socket)
      if (transfer.closed) {
        return
      }
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      bridge(transfer, client, opened.socket, head, Buffer.alloc(0))
    } catch {
      failSocket(client, 502)
      transfer.finish()
    }
  }

  async function forwardUpgrade(
    request: IncomingMessage,
    client: Duplex,
    head: Buffer
  ): Promise<void> {
    const route = authenticate(request)
    if (!route) {
      failSocket(client, 407)
      return
    }
    let target: ProcessProxyTarget
    try {
      target = parseProcessProxyTarget(request.url, 'upgrade')
    } catch {
      failSocket(client, 400)
      return
    }
    const transfer = transferFor(route, target, client)
    if (!transfer) {
      failSocket(client, 403)
      return
    }
    client.pause()
    try {
      const opened = await openProcessProxyConnection(route, target, {
        tunnel: false,
        listenerPort: options.getPort(),
        signal: transfer.signal,
        trackSocket: transfer.trackSocket
      })
      await transfer.attach(opened.socket)
      if (transfer.closed) {
        return
      }
      const headers = forwardHeaders(request.headers)
      headers.host = processProxyAuthority(target)
      headers.connection = 'Upgrade'
      headers.upgrade = request.headers.upgrade
      if (opened.proxyAuthorization) {
        headers['proxy-authorization'] = opened.proxyAuthorization
      }
      const outbound = requestHttp({
        hostname: target.domain,
        port: target.port,
        method: request.method,
        path: opened.path,
        headers,
        createConnection: () => opened.socket
      })
      outbound.once('error', () => {
        failSocket(client, 502)
        transfer.finish()
      })
      outbound.once('response', () => {
        failSocket(client, 502)
        transfer.finish()
      })
      outbound.once('upgrade', (response, upstream, upstreamHead) => {
        const responseHeaders = forwardHeaders(response.headers)
        responseHeaders.connection = 'Upgrade'
        responseHeaders.upgrade = response.headers.upgrade
        client.write(`HTTP/1.1 101 Switching Protocols\r\n${serializeHeaders(responseHeaders)}\r\n`)
        bridge(transfer, client, upstream, head, upstreamHead)
      })
      outbound.end()
    } catch {
      failSocket(client, 502)
      transfer.finish()
    }
  }

  return { forwardRequest, forwardTunnel, forwardUpgrade }
}

function bridge(
  transfer: ActiveTransfer,
  client: Duplex,
  upstream: Duplex,
  clientHead: Buffer,
  upstreamHead: Buffer
): void {
  upstream.once('error', () => transfer.close())
  upstream.once('close', () => transfer.close())
  if (clientHead.length) {
    transfer.sent(clientHead.length)
    upstream.write(clientHead)
  }
  if (upstreamHead.length) {
    transfer.received(upstreamHead.length)
    client.write(upstreamHead)
  }
  client.on('data', (chunk: Buffer) => transfer.sent(chunk.length))
  upstream.on('data', (chunk: Buffer) => transfer.received(chunk.length))
  client.pipe(upstream)
  upstream.pipe(client)
}

function forwardHeaders(headers: IncomingMessage['headers']): OutgoingHttpHeaders {
  const nominated = new Set(
    (headers.connection ?? '').split(',').map((value) => value.trim().toLowerCase())
  )
  return Object.fromEntries(
    Object.entries(headers).filter(([name]) => !HOP_HEADERS.has(name) && !nominated.has(name))
  )
}

function serializeHeaders(headers: OutgoingHttpHeaders): string {
  return Object.entries(headers)
    .flatMap(([name, value]) =>
      (Array.isArray(value) ? value : value === undefined ? [] : [value]).map(
        (entry) => `${name}: ${entry}\r\n`
      )
    )
    .join('')
}

export function failResponse(response: ServerResponse, status: number): void {
  if (response.destroyed || response.writableEnded) {
    return
  }
  if (response.headersSent) {
    response.destroy()
    return
  }
  response.writeHead(status, {
    connection: 'close',
    ...(status === 407 ? { 'proxy-authenticate': 'Basic realm="Orca process proxy"' } : {})
  })
  response.end()
}

export function failSocket(socket: Duplex, status: number): void {
  if (socket.destroyed || socket.writableEnded) {
    return
  }
  socket.end(
    `HTTP/1.1 ${status} Proxy Request Refused\r\nConnection: close\r\nContent-Length: 0\r\n${status === 407 ? 'Proxy-Authenticate: Basic realm="Orca process proxy"\r\n' : ''}\r\n`,
    () => socket.destroy()
  )
}
