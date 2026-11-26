import { createServer } from 'node:net'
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

it('negotiates authenticated SOCKS5 without downgrading credentials and preserves tunneled bytes', async () => {
  const credentials: string[] = []
  const socks = createServer((socket) => {
    socket.on('error', () => {})
    void (async () => {
      expect(await collectBytes(socket, 3)).toEqual(Buffer.from([5, 1, 2]))
      socket.write(Buffer.from([5, 2]))
      const authentication = await collectBytes(socket, 11)
      expect([...authentication.subarray(0, 2)]).toEqual([1, 4])
      expect(authentication[6]).toBe(4)
      const supplied = `${authentication.subarray(2, 6).toString()}:${authentication.subarray(7).toString()}`
      credentials.push(supplied)
      if (supplied !== 'name:p@ss') {
        socket.end(Buffer.from([1, 1]))
        return
      }
      socket.write(Buffer.from([1, 0]))
      const request = await collectBytes(socket, 26)
      expect([...request.subarray(0, 5)]).toEqual([5, 1, 0, 3, 19])
      expect(request.subarray(5, -2).toString()).toBe('destination.invalid')
      expect(request.readUInt16BE(request.length - 2)).toBe(443)
      socket.write(
        Buffer.concat([Buffer.from([5, 0, 0, 1, 127, 0, 0, 1, 1, 1]), Buffer.from('ready')])
      )
      socket.pipe(socket)
    })().catch(() => socket.destroy())
  })
  const socksPort = await listen(socks)
  cleanups.push(() => closeServer(socks))
  const fixture = await proxyFixture()
  cleanups.push(fixture.close)
  const route = fixture.proxy.registerRoute({
    environment: { HTTPS_PROXY: `socks5://name:p%40ss@127.0.0.1:${socksPort}` },
    source: 'agent'
  })
  const tunnel = await rawProxyRequest(
    fixture.port,
    `CONNECT destination.invalid:443 HTTP/1.1\r\nProxy-Authorization: ${proxyAuthorization(route.environment)}\r\n\r\nearly`
  )
  expect(tunnel.head).toContain('200')
  expect((await collectBytes(tunnel.socket, 10, tunnel.remainder)).toString()).toBe('readyearly')
  tunnel.socket.destroy()
  const wrong = fixture.proxy.registerRoute({
    environment: { HTTPS_PROXY: `socks5://name:nope@127.0.0.1:${socksPort}` },
    source: 'agent'
  })
  const refused = await rawProxyRequest(
    fixture.port,
    `CONNECT destination.invalid:443 HTTP/1.1\r\nProxy-Authorization: ${proxyAuthorization(wrong.environment)}\r\n\r\n`
  )
  expect(refused.head).toContain('502')
  refused.socket.destroy()
  expect(credentials).toEqual(['name:p@ss', 'name:nope'])
})
