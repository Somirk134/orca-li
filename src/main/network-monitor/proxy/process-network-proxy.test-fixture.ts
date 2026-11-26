import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import {
  createServer,
  request,
  type IncomingMessage,
  type Server,
  type ServerResponse
} from 'node:http'
import { connect, type Server as TcpServer, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Duplex } from 'node:stream'
import { createNetworkMonitorService } from '../network-monitor-service'
import { createProcessNetworkProxy } from './process-network-proxy'
import { createFakeWindowsSecurity } from '../../../shared/secure-storage/windows-security-addon.test-fixture'
import {
  resetWindowsSecurityLoadForTests,
  setWindowsSecurityForTests
} from '../../../shared/secure-storage/windows-security-addon'

export async function listen(server: Server | TcpServer): Promise<number> {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('Missing listener address')
  }
  return address.port
}

export async function closeServer(server: Server | TcpServer): Promise<void> {
  if ('closeAllConnections' in server) {
    server.closeAllConnections()
  }
  await new Promise<void>((resolve) => server.close(() => resolve()))
}

export async function proxyFixture(): Promise<{
  monitor: ReturnType<typeof createNetworkMonitorService>
  proxy: ReturnType<typeof createProcessNetworkProxy>
  port: number
  authorization: string
  environment: Record<string, string>
  configPath: string
  close(): Promise<void>
}> {
  const directory = await mkdtemp(join(tmpdir(), 'orca-process-proxy-'))
  const configPath = join(directory, 'network-monitor.json')
  setWindowsSecurityForTests(createFakeWindowsSecurity())
  const monitor = createNetworkMonitorService({ configPath })
  const state = await monitor.getState()
  await monitor.configure({ enabled: true, rules: [], expectedRevision: state.revision })
  const proxy = createProcessNetworkProxy({ monitor })
  const { port } = await proxy.start()
  const route = proxy.registerRoute({
    environment: {},
    source: 'terminal',
    sessionId: 'test-session'
  })
  return {
    monitor,
    proxy,
    port,
    authorization: proxyAuthorization(route.environment),
    environment: route.environment,
    configPath,
    close: async () => {
      await proxy.close()
      await rm(directory, { recursive: true, force: true })
      resetWindowsSecurityLoadForTests()
    }
  }
}

export function proxyAuthorization(environment: Record<string, string>): string {
  const url = new URL(environment.HTTP_PROXY!)
  return `Basic ${Buffer.from(`${decodeURIComponent(url.username)}:${decodeURIComponent(url.password)}`).toString('base64')}`
}

export function httpThroughProxy(
  port: number,
  authorization: string,
  target: string,
  headers: Record<string, string> = {}
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const outgoing = request(
      {
        host: '127.0.0.1',
        port,
        path: target,
        headers: { ...headers, 'proxy-authorization': authorization }
      },
      (incoming) => {
        const chunks: Buffer[] = []
        incoming.on('data', (chunk: Buffer) => chunks.push(chunk))
        incoming.once('error', reject)
        incoming.once('end', () =>
          resolve({ status: incoming.statusCode ?? 0, body: Buffer.concat(chunks).toString() })
        )
      }
    )
    outgoing.once('error', reject)
    outgoing.end()
  })
}

export async function rawProxyRequest(
  port: number,
  text: string
): Promise<{ socket: Socket; head: string; remainder: Buffer }> {
  const socket = connect(port, '127.0.0.1')
  socket.on('error', () => {})
  await once(socket, 'connect')
  const response = new Promise<{ socket: Socket; head: string; remainder: Buffer }>(
    (resolve, reject) => {
      let buffered = Buffer.alloc(0)
      const onData = (chunk: Buffer): void => {
        buffered = Buffer.concat([buffered, chunk])
        const end = buffered.indexOf('\r\n\r\n')
        if (end !== -1) {
          socket.off('data', onData)
          socket.off('error', reject)
          socket.pause()
          resolve({
            socket,
            head: buffered.subarray(0, end).toString(),
            remainder: buffered.subarray(end + 4)
          })
        }
      }
      socket.on('data', onData)
      socket.once('error', reject)
    }
  )
  socket.write(text)
  return response
}

export function collectBytes(
  socket: Duplex,
  length: number,
  initial: Buffer = Buffer.alloc(0)
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    let buffered = initial
    const onData = (chunk: Buffer): void => {
      buffered = Buffer.concat([buffered, chunk])
      if (buffered.length >= length) {
        socket.off('data', onData)
        socket.off('error', reject)
        socket.pause()
        resolve(buffered)
      }
    }
    socket.on('data', onData)
    socket.once('error', reject)
    if (buffered.length >= length) {
      onData(Buffer.alloc(0))
    } else {
      socket.resume()
    }
  })
}

export function originServer(
  handler: (request: IncomingMessage, response: ServerResponse) => void
): Server {
  return createServer(handler)
}
