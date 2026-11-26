import { once } from 'node:events'
import { createServer, request } from 'node:http'
import { connect, createServer as createTcpServer, type Socket } from 'node:net'
import { afterEach, expect, it } from 'vitest'
import {
  closeServer,
  collectBytes,
  listen,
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

it('streams an upload response before upload completion and accounts for body bytes', async () => {
  const origin = createServer((incoming, response) => incoming.pipe(response))
  const originPort = await listen(origin)
  cleanups.push(() => closeServer(origin))
  const fixture = await proxyFixture()
  cleanups.push(fixture.close)
  const outgoing = request({
    host: '127.0.0.1',
    port: fixture.port,
    method: 'POST',
    path: `http://127.0.0.1:${originPort}/stream`,
    headers: { 'proxy-authorization': fixture.authorization }
  })
  outgoing.on('error', () => {})
  outgoing.write('first')
  const [incoming] = await once(outgoing, 'response')
  const [first] = await once(incoming, 'data')
  expect(Buffer.from(first).toString()).toBe('first')
  const rest: Buffer[] = []
  incoming.on('data', (chunk: Buffer) => rest.push(chunk))
  const done = once(incoming, 'end')
  outgoing.end('last')
  await done
  expect(Buffer.concat(rest).toString()).toBe('last')
  const [activity] = (await fixture.monitor.listActivity()).entries
  expect(activity).toMatchObject({ bytesSent: 9, bytesReceived: 9, sessionId: 'test-session' })
})

it('preserves CONNECT early bytes and bidirectional binary data through an authenticated upstream', async () => {
  const sockets = new Set<Socket>()
  const echo = createTcpServer((socket) => {
    sockets.add(socket)
    socket.on('error', () => {})
    socket.once('close', () => sockets.delete(socket))
    socket.pipe(socket)
  })
  const echoPort = await listen(echo)
  cleanups.push(async () => {
    for (const socket of sockets) {
      socket.destroy()
    }
    await closeServer(echo)
  })
  let authorization: string | undefined
  const upstream = createServer()
  upstream.on('connect', (incoming, client, head) => {
    authorization = incoming.headers['proxy-authorization']
    const opened = connect(echoPort, '127.0.0.1', () => {
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      if (head.length) {
        opened.write(head)
      }
      client.pipe(opened)
      opened.pipe(client)
    })
    client.once('close', () => opened.destroy())
    opened.once('error', () => client.destroy())
  })
  const upstreamPort = await listen(upstream)
  cleanups.push(() => closeServer(upstream))
  const fixture = await proxyFixture()
  cleanups.push(fixture.close)
  const route = fixture.proxy.registerRoute({
    environment: {},
    source: 'agent',
    proxySettings: {
      httpProxyUrl: `http://name:secret@127.0.0.1:${upstreamPort}`,
      httpProxyBypassRules: '<-loopback>'
    }
  })
  const tunnel = await rawProxyRequest(
    fixture.port,
    `CONNECT 127.0.0.1:${echoPort} HTTP/1.1\r\nProxy-Authorization: ${proxyAuthorization(route.environment)}\r\n\r\nearly`
  )
  expect(tunnel.head).toContain('200')
  expect((await collectBytes(tunnel.socket, 5, tunnel.remainder)).toString()).toBe('early')
  expect(authorization).toBe(`Basic ${Buffer.from('name:secret').toString('base64')}`)
  const binary = Buffer.alloc(1024 * 1024, 173)
  const received = collectBytes(tunnel.socket, binary.length)
  tunnel.socket.write(binary)
  expect(await received).toEqual(binary)
  const [activity] = (await fixture.monitor.listActivity()).entries
  expect(activity).toMatchObject({
    bytesSent: binary.length + 5,
    bytesReceived: binary.length + 5,
    connectionState: 'open'
  })
  tunnel.socket.destroy()
})

it('forwards WebSocket upgrade early data without leaking local proxy credentials', async () => {
  let originAuthorization: string | undefined
  const origin = createServer()
  origin.on('upgrade', (incoming, socket, head) => {
    originAuthorization = incoming.headers['proxy-authorization']
    socket.on('error', () => {})
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\nready'
    )
    if (head.length) {
      socket.write(head)
    }
    socket.pipe(socket)
  })
  const originPort = await listen(origin)
  cleanups.push(() => closeServer(origin))
  const fixture = await proxyFixture()
  cleanups.push(fixture.close)
  const connection = await rawProxyRequest(
    fixture.port,
    `GET ws://127.0.0.1:${originPort}/socket?private=value HTTP/1.1\r\nHost: 127.0.0.1:${originPort}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nProxy-Authorization: ${fixture.authorization}\r\n\r\nearly`
  )
  expect(connection.head).toContain('101')
  expect((await collectBytes(connection.socket, 10, connection.remainder)).toString()).toBe(
    'readyearly'
  )
  const echoed = collectBytes(connection.socket, 7)
  connection.socket.write('message')
  expect((await echoed).toString()).toBe('message')
  expect(originAuthorization).toBeUndefined()
  const [activity] = (await fixture.monitor.listActivity()).entries
  expect(activity).toMatchObject({ protocol: 'ws', bytesSent: 12, bytesReceived: 17 })
  connection.socket.destroy()
})
