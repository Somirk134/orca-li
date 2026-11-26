import { once } from 'node:events'
import { createServer as createTcpServer } from 'node:net'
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

it('requires per-route credentials, removes proxy credentials at the origin and revokes routes independently', async () => {
  let requests = 0
  let originAuthorization: string | undefined
  const origin = originServer((request, response) => {
    requests += 1
    originAuthorization = request.headers['proxy-authorization']
    response.end('origin')
  })
  const originPort = await listen(origin)
  cleanups.push(() => closeServer(origin))
  const fixture = await proxyFixture()
  cleanups.push(fixture.close)
  const target = `http://127.0.0.1:${originPort}/private?secret=value`
  expect((await httpThroughProxy(fixture.port, '', target)).status).toBe(407)
  expect((await httpThroughProxy(fixture.port, 'Basic wrong', target)).status).toBe(407)
  expect(requests).toBe(0)
  expect(await httpThroughProxy(fixture.port, fixture.authorization, target)).toEqual({
    status: 200,
    body: 'origin'
  })
  expect(originAuthorization).toBeUndefined()
  const second = fixture.proxy.registerRoute({
    environment: { NO_PROXY: '*', no_proxy: '127.0.0.1' },
    source: 'agent'
  })
  expect(second.environment.NO_PROXY).toBe('')
  expect(second.environment.no_proxy).toBe('')
  second.release()
  expect(
    (await httpThroughProxy(fixture.port, proxyAuthorization(second.environment), target)).status
  ).toBe(407)
  expect((await httpThroughProxy(fixture.port, fixture.authorization, target)).status).toBe(200)
  expect(JSON.stringify(await fixture.monitor.listActivity())).not.toMatch(
    /private|secret|Basic|orca:/u
  )
})

it('refuses malformed authority and proxy recursion before opening an upstream connection', async () => {
  const fixture = await proxyFixture()
  cleanups.push(fixture.close)
  expect((await httpThroughProxy(fixture.port, fixture.authorization, '/relative')).status).toBe(
    400
  )
  expect(
    (await httpThroughProxy(fixture.port, fixture.authorization, 'http://user:password@127.0.0.1/'))
      .status
  ).toBe(400)
  expect(
    (
      await httpThroughProxy(
        fixture.port,
        fixture.authorization,
        `http://localhost:${fixture.port}/`
      )
    ).status
  ).toBe(502)
  const reply = await rawProxyRequest(
    fixture.port,
    `CONNECT user:password@localhost:443 HTTP/1.1\r\nHost: localhost:443\r\nProxy-Authorization: ${fixture.authorization}\r\n\r\n`
  )
  expect(reply.head).toContain('400')
  reply.socket.destroy()
})

it('blocks new connections and cuts a live tunnel when rules become enabled, then closes revoked routes', async () => {
  const echo = createTcpServer((socket) => {
    socket.on('error', () => {})
    socket.pipe(socket)
  })
  const echoPort = await listen(echo)
  cleanups.push(() => closeServer(echo))
  const fixture = await proxyFixture()
  cleanups.push(fixture.close)
  let state = await fixture.monitor.getState()
  state = await fixture.monitor.configure({
    enabled: false,
    rules: [],
    expectedRevision: state.revision
  })
  const tunnel = await rawProxyRequest(
    fixture.port,
    `CONNECT 127.0.0.1:${echoPort} HTTP/1.1\r\nHost: 127.0.0.1:${echoPort}\r\nProxy-Authorization: ${fixture.authorization}\r\n\r\n`
  )
  expect(tunnel.head).toContain('200')
  tunnel.socket.write('before-rule')
  expect((await collectBytes(tunnel.socket, 11, tunnel.remainder)).toString()).toBe('before-rule')
  const closed = once(tunnel.socket, 'close')
  tunnel.socket.resume()
  await fixture.monitor.configure({
    enabled: true,
    rules: [{ domain: '127.0.0.1', includeSubdomains: false }],
    expectedRevision: state.revision
  })
  await closed
  expect(
    (await httpThroughProxy(fixture.port, fixture.authorization, `http://127.0.0.1:${echoPort}/`))
      .status
  ).toBe(403)
  state = await fixture.monitor.getState()
  await fixture.monitor.configure({ enabled: true, rules: [], expectedRevision: state.revision })
  const route = fixture.proxy.registerRoute({ environment: {}, source: 'agent' })
  const next = await rawProxyRequest(
    fixture.port,
    `CONNECT 127.0.0.1:${echoPort} HTTP/1.1\r\nProxy-Authorization: ${proxyAuthorization(route.environment)}\r\n\r\n`
  )
  expect(next.head).toContain('200')
  const revoked = once(next.socket, 'close')
  next.socket.resume()
  route.release()
  await revoked
})

it('keeps authenticated upstream routing and its bypass decisions behind monitoring', async () => {
  let upstreamAuthorization: string | undefined
  let upstreamPath: string | undefined
  const upstream = originServer((request, response) => {
    upstreamAuthorization = request.headers['proxy-authorization']
    upstreamPath = request.url
    response.end('upstream')
  })
  const upstreamPort = await listen(upstream)
  cleanups.push(() => closeServer(upstream))
  const fixture = await proxyFixture()
  cleanups.push(fixture.close)
  const route = fixture.proxy.registerRoute({
    environment: { NO_PROXY: 'bypass.invalid' },
    source: 'agent',
    proxySettings: { httpProxyUrl: `http://user:p%40ss@127.0.0.1:${upstreamPort}` }
  })
  const target = 'http://origin.invalid/stream?private=value'
  expect(
    await httpThroughProxy(fixture.port, proxyAuthorization(route.environment), target)
  ).toEqual({ status: 200, body: 'upstream' })
  expect(upstreamPath).toBe(target)
  expect(upstreamAuthorization).toBe(`Basic ${Buffer.from('user:p@ss').toString('base64')}`)
  const state = await fixture.monitor.getState()
  await fixture.monitor.configure({
    enabled: true,
    rules: [{ domain: 'origin.invalid', includeSubdomains: false }],
    expectedRevision: state.revision
  })
  upstreamPath = undefined
  expect(
    (await httpThroughProxy(fixture.port, proxyAuthorization(route.environment), target)).status
  ).toBe(403)
  expect(upstreamPath).toBeUndefined()
})
