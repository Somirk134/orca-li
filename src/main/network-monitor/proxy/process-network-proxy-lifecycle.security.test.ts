import { once } from 'node:events'
import { writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { connect, type Socket } from 'node:net'
import { afterEach, expect, it } from 'vitest'
import {
  closeServer,
  collectBytes,
  httpThroughProxy,
  listen,
  originServer,
  proxyAuthorization,
  proxyFixture,
  rawProxyRequest
} from './process-network-proxy.test-fixture'

const cleanups: (() => Promise<void>)[] = []
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).toReversed()) {
    await cleanup()
  }
})

it('cancels an upstream handshake before acknowledging a new blocking policy or corrupt configuration', async () => {
  const upstream = createServer()
  const pending = new Set<Socket>()
  upstream.on('connection', (socket) => {
    pending.add(socket)
    socket.once('close', () => pending.delete(socket))
    socket.on('error', () => {})
  })
  const upstreamPort = await listen(upstream)
  cleanups.push(async () => {
    for (const socket of pending) {
      socket.destroy()
    }
    await closeServer(upstream)
  })
  const fixture = await proxyFixture()
  cleanups.push(fixture.close)
  const route = fixture.proxy.registerRoute({
    environment: { HTTPS_PROXY: `http://127.0.0.1:${upstreamPort}` },
    source: 'agent'
  })
  for (const corrupt of [false, true]) {
    const connecting = once(upstream, 'connect')
    const client = connect(fixture.port, '127.0.0.1')
    client.on('error', () => {})
    await once(client, 'connect')
    const response: Buffer[] = []
    client.on('data', (data: Buffer) => response.push(data))
    client.write(
      `CONNECT pending.invalid:443 HTTP/1.1\r\nProxy-Authorization: ${proxyAuthorization(route.environment)}\r\n\r\n`
    )
    const [, upstreamClient] = await connecting
    upstreamClient.resume()
    upstreamClient.once('end', () => upstreamClient.end())
    const upstreamClosed = once(upstreamClient, 'close')
    const clientClosed = once(client, 'close')
    if (corrupt) {
      await writeFile(fixture.configPath, '{broken')
      await fixture.monitor.reload()
    } else {
      const state = await fixture.monitor.getState()
      await fixture.monitor.configure({
        enabled: true,
        rules: [{ domain: 'pending.invalid', includeSubdomains: false }],
        expectedRevision: state.revision
      })
    }
    await fixture.proxy.refreshPolicy()
    await Promise.all([clientClosed, upstreamClosed])
    expect(Buffer.concat(response).toString()).not.toContain('200')
    expect((await fixture.monitor.listActivity()).entries[0]).toMatchObject({
      connectionState: 'closed'
    })
    await fixture.proxy.refreshPolicy()
    const state = await fixture.monitor.getState()
    await fixture.monitor.configure({ enabled: true, rules: [], expectedRevision: state.revision })
  }
})

it('preserves separate HTTP and HTTPS upstreams and unwraps inherited local routes', async () => {
  let httpRequests = 0
  let httpsRequests = 0
  const httpProxy = originServer((_request, response) => {
    httpRequests += 1
    response.end('http-upstream')
  })
  const httpsProxy = createServer()
  httpsProxy.on('connect', (_request, socket) => {
    httpsRequests += 1
    socket.on('error', () => {})
    socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
    socket.pipe(socket)
  })
  const httpPort = await listen(httpProxy)
  const httpsPort = await listen(httpsProxy)
  cleanups.push(
    () => closeServer(httpProxy),
    () => closeServer(httpsProxy)
  )
  const fixture = await proxyFixture()
  cleanups.push(fixture.close)
  const route = fixture.proxy.registerRoute({
    environment: {
      HTTP_PROXY: `http://127.0.0.1:${httpPort}`,
      HTTPS_PROXY: `http://127.0.0.1:${httpsPort}`
    },
    source: 'terminal'
  })
  const nested = fixture.proxy.registerRoute({ environment: route.environment, source: 'agent' })
  route.release()
  const authorization = proxyAuthorization(nested.environment)
  expect(
    await httpThroughProxy(fixture.port, authorization, 'http://127.0.0.1:1/development')
  ).toEqual({ status: 200, body: 'http-upstream' })
  const tunnel = await rawProxyRequest(
    fixture.port,
    `CONNECT 127.0.0.1:2 HTTP/1.1\r\nProxy-Authorization: ${authorization}\r\n\r\nsecure`
  )
  expect(tunnel.head).toContain('200')
  expect((await collectBytes(tunnel.socket, 6, tunnel.remainder)).toString()).toBe('secure')
  expect(httpRequests).toBe(1)
  expect(httpsRequests).toBe(1)
  tunnel.socket.destroy()
})
