import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer, type RequestListener, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createFakeWindowsSecurity } from '../../shared/secure-storage/windows-security-addon.test-fixture'
import {
  resetWindowsSecurityLoadForTests,
  setWindowsSecurityForTests
} from '../../shared/secure-storage/windows-security-addon'
import { getMainHttpClient } from '../network/http-client'
import { initializeActiveNetworkMonitor } from './network-monitor-active'
import { getNetworkMonitorService } from './network-monitor-service'

let directory: string
let server: Server
let destinationServer: Server
let origin: string
let destination: string
let handler: RequestListener
let requested: string[]

async function listen(server: Server): Promise<string> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('Expected an assigned HTTP port')
  }
  return `http://127.0.0.1:${address.port}`
}

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'orca-network-fetch-'))
  setWindowsSecurityForTests(createFakeWindowsSecurity())
  requested = []
  handler = (request, response) => {
    requested.push(request.url ?? '')
    if (request.url?.startsWith('/redirect')) {
      const input = new URL(request.url, origin)
      response.writeHead(Number(input.searchParams.get('status') ?? '302'), {
        location: input.searchParams.get('to') ?? '/echo'
      })
      response.end()
      return
    }
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => chunks.push(chunk))
    request.on('end', () => {
      response.setHeader('content-type', 'application/json')
      response.end(
        JSON.stringify({
          method: request.method,
          body: Buffer.concat(chunks).toString(),
          authorization: request.headers.authorization ?? null,
          cookie: request.headers.cookie ?? null,
          contentType: request.headers['content-type'] ?? null
        })
      )
    })
  }
  server = createServer((request, response) => handler(request, response))
  destinationServer = createServer((request, response) => handler(request, response))
  origin = await listen(server)
  destination = await listen(destinationServer)
  await writeFile(
    join(directory, 'network-monitor.json'),
    JSON.stringify({
      version: 1,
      enabled: true,
      rules: [{ domain: 'localhost', includeSubdomains: false }]
    })
  )
  await initializeActiveNetworkMonitor(directory)
})

afterEach(async () => {
  for (const item of [server, destinationServer]) {
    item.closeAllConnections()
    await new Promise<void>((resolve) => item.close(() => resolve()))
  }
  const service = getNetworkMonitorService(directory)
  const state = await service.getState()
  await service.configure({ enabled: false, rules: [], expectedRevision: state.revision })
  await rm(directory, { recursive: true, force: true })
  resetWindowsSecurityLoadForTests()
})

it('checks redirect destinations before sending and retains only destination metadata', async () => {
  const target = `${origin.replace('127.0.0.1', 'localhost')}/private?token=private-secret`
  await expect(
    getMainHttpClient().fetch(`${origin}/redirect?to=${encodeURIComponent(target)}`, {
      headers: { authorization: 'Bearer private-secret' }
    })
  ).rejects.toThrow('blocked by the network monitor')
  expect(requested).toHaveLength(1)
  const page = await getNetworkMonitorService(directory).listActivity()
  expect(page.entries.map(({ domain, decision }) => ({ domain, decision }))).toEqual([
    { domain: 'localhost', decision: 'blocked' },
    { domain: '127.0.0.1', decision: 'allowed' }
  ])
  expect(JSON.stringify(page)).not.toMatch(/private|secret|token|Bearer|headers/u)
})

it('preserves replayable redirects and removes credentials when the origin changes', async () => {
  const client = getMainHttpClient()
  const sameOrigin = await client.fetch(`${origin}/redirect?status=307`, {
    method: 'POST',
    body: 'kept',
    headers: { authorization: 'Bearer same-origin', 'content-type': 'text/plain' }
  })
  expect(sameOrigin.url).toBe(`${origin}/echo`)
  expect(sameOrigin.redirected).toBe(true)
  const cloned = sameOrigin.clone()
  expect(cloned.redirected).toBe(true)
  expect(await cloned.json()).toEqual({
    method: 'POST',
    body: 'kept',
    authorization: 'Bearer same-origin',
    cookie: null,
    contentType: 'text/plain'
  })
  await sameOrigin.body?.cancel()

  const crossOrigin = await client.fetch(
    `${origin}/redirect?status=303&to=${encodeURIComponent(`${destination}/echo`)}`,
    {
      method: 'PUT',
      body: 'private',
      headers: {
        authorization: 'Bearer private',
        cookie: 'session=private',
        'content-type': 'text/plain'
      }
    }
  )
  expect(await crossOrigin.json()).toEqual({
    method: 'GET',
    body: '',
    authorization: null,
    cookie: null,
    contentType: null
  })
  const form = new FormData()
  form.set('message', 'form-value')
  const multipart = await client.fetch(`${origin}/redirect?status=308`, {
    method: 'POST',
    body: form
  })
  const received = await multipart.json()
  expect(received.method).toBe('POST')
  expect(received.body).toContain('form-value')
  expect(received.body).toContain(received.contentType.split('boundary=')[1])
})

it('respects manual and error modes without following an unchecked location', async () => {
  const client = getMainHttpClient()
  const manual = await client.fetch(`${origin}/redirect`, { redirect: 'manual' })
  expect(manual.status).toBe(302)
  expect(manual.redirected).toBe(false)
  await manual.body?.cancel()
  await expect(client.fetch(`${origin}/redirect`, { redirect: 'error' })).rejects.toThrow(
    'redirect'
  )
  expect(requested).toHaveLength(2)
})

it('applies a newly enabled policy before releasing an in-flight redirect', async () => {
  const service = getNetworkMonitorService(directory)
  const initial = await service.getState()
  const disabled = await service.configure({
    enabled: false,
    rules: [],
    expectedRevision: initial.revision
  })
  let release = (): void => {
    throw new Error('The request has not arrived')
  }
  const arrived = new Promise<void>((resolve) => {
    handler = (request, response) => {
      requested.push(request.url ?? '')
      release = () => {
        response.writeHead(302, { location: origin.replace('127.0.0.1', 'localhost') })
        response.end()
      }
      resolve()
    }
  })
  const pending = getMainHttpClient().fetch(origin)
  await arrived
  await service.configure({
    enabled: true,
    rules: [{ domain: 'localhost', includeSubdomains: false }],
    expectedRevision: disabled.revision
  })
  release()
  await expect(pending).rejects.toThrow('blocked by the network monitor')
  expect(requested).toHaveLength(1)
})

it('blocks new requests with an unreadable policy until explicit repair', async () => {
  const damaged = join(directory, 'damaged')
  await initializeActiveNetworkMonitor(damaged)
  const fresh = await getMainHttpClient().fetch(origin)
  await fresh.body?.cancel()
  const brokenDirectory = join(directory, 'broken')
  await mkdir(brokenDirectory)
  await writeFile(join(brokenDirectory, 'network-monitor.json'), '{broken')
  await initializeActiveNetworkMonitor(brokenDirectory)
  await expect(getMainHttpClient().fetch(origin)).rejects.toThrow('blocked by the network monitor')
  expect(requested).toHaveLength(1)
  const service = getNetworkMonitorService(brokenDirectory)
  const state = await service.getState()
  await service.configure({ enabled: false, rules: [], expectedRevision: state.revision })
  const repaired = await getMainHttpClient().fetch(origin)
  await repaired.body?.cancel()
  expect(requested).toHaveLength(2)
})
