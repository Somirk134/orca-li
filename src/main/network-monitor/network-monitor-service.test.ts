import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createFakeWindowsSecurity } from '../../shared/secure-storage/windows-security-addon.test-fixture'
import {
  resetWindowsSecurityLoadForTests,
  setWindowsSecurityForTests
} from '../../shared/secure-storage/windows-security-addon'
import { createNetworkMonitorService, getNetworkMonitorService } from './network-monitor-service'

let directory: string
let configPath: string

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'orca-network-monitor-'))
  configPath = join(directory, 'network-monitor.json')
  setWindowsSecurityForTests(createFakeWindowsSecurity())
})

afterEach(async () => {
  await rm(directory, { force: true, recursive: true })
  resetWindowsSecurityLoadForTests()
})

it('holds covered requests during loading and repairs unavailable configurations without releasing requests early', async () => {
  for (const damaged of [
    '{broken',
    JSON.stringify({ version: 2, enabled: false, rules: [] }),
    JSON.stringify({
      version: 1,
      enabled: false,
      rules: [{ domain: '*.test', includeSubdomains: true }]
    }),
    'x'.repeat(128 * 1024 + 1)
  ]) {
    await writeFile(configPath, damaged)
    const service = createNetworkMonitorService({ configPath })
    expect(service.shouldIntercept()).toBe(true)
    expect(service.evaluate('https://example.com/loading', 'app-http')).toEqual({
      decision: 'unavailable'
    })
    expect(service.evaluate('file:///private/config', 'desktop')).toBeNull()
    const unavailable = await service.getState()
    expect(unavailable.status).toBe('unavailable')
    expect(service.shouldIntercept()).toBe(true)
    const repaired = await service.configure({
      enabled: false,
      rules: [],
      expectedRevision: unavailable.revision
    })
    expect(repaired.status).toBe('ready')
    expect(repaired.revision).not.toBe(unavailable.revision)
    expect(service.shouldIntercept()).toBe(false)
    expect(service.evaluate('https://example.com/after', 'app-http')).toBeNull()
    expect((await service.listActivity()).entries).toHaveLength(1)
  }
})

it('serializes compare-and-set writes and reopens normalized private policy with a fresh revision', async () => {
  const service = createNetworkMonitorService({ configPath })
  const initial = await service.getState()
  const results = await Promise.allSettled([
    service.configure({
      enabled: true,
      rules: [{ domain: 'EXAMPLE.COM.', includeSubdomains: true }],
      expectedRevision: initial.revision
    }),
    service.configure({ enabled: false, rules: [], expectedRevision: initial.revision })
  ])
  expect(results.map((result) => result.status)).toEqual(['fulfilled', 'rejected'])
  const saved = await service.getState()
  expect(saved.enabled).toBe(true)
  expect(saved.rules).toEqual([{ domain: 'example.com', includeSubdomains: true }])
  expect(JSON.parse(await readFile(configPath, 'utf8'))).toEqual({
    version: 1,
    enabled: true,
    rules: [{ domain: 'example.com', includeSubdomains: true }]
  })
  if (process.platform !== 'win32') {
    expect((await stat(configPath)).mode & 0o777).toBe(0o600)
  }
  const reopened = createNetworkMonitorService({ configPath })
  const restored = await reopened.getState()
  expect(restored).toEqual({ ...saved, revision: restored.revision })
  expect(restored.revision).not.toBe(saved.revision)
  await expect(
    reopened.configure({ enabled: false, rules: [], expectedRevision: saved.revision })
  ).rejects.toThrow('settings changed')
  expect(reopened.evaluate('https://child.example.com/', 'browser')).toEqual({
    decision: 'blocked',
    matchedRule: { domain: 'example.com', includeSubdomains: true }
  })
  expect(getNetworkMonitorService(directory)).toBe(getNetworkMonitorService(join(directory, '.')))
  expect(getNetworkMonitorService(join(directory, 'other'))).not.toBe(
    getNetworkMonitorService(directory)
  )
})

it('keeps the last known policy if a replacement cannot be written', async () => {
  const service = createNetworkMonitorService({ configPath })
  const initial = await service.getState()
  const saved = await service.configure({
    enabled: true,
    rules: [{ domain: 'example.com', includeSubdomains: false }],
    expectedRevision: initial.revision
  })
  await rm(configPath)
  await mkdir(configPath)
  await expect(
    service.configure({ enabled: false, rules: [], expectedRevision: saved.revision })
  ).rejects.toThrow('could not be saved')
  expect(await service.getState()).toEqual(saved)
  expect(service.evaluate('https://example.com/', 'desktop')?.decision).toBe('blocked')
})

it('bounds sanitized activity, isolates snapshots and never persists request metadata', async () => {
  const service = createNetworkMonitorService({ configPath })
  const initial = await service.getState()
  await service.configure({
    enabled: true,
    rules: [{ domain: 'example.com', includeSubdomains: false }],
    expectedRevision: initial.revision
  })
  const saved = await readFile(configPath, 'utf8')
  const state = await service.getState()
  state.rules.length = 0
  const evaluation = service.evaluate(
    'https://user:secret@example.com/private?token=secret#private',
    'desktop'
  )
  expect(evaluation?.decision).toBe('blocked')
  if (evaluation?.matchedRule) {
    evaluation.matchedRule.domain = 'changed.test'
  }
  for (let index = 0; index < 1004; index++) {
    service.evaluate('https://example.com/private?token=secret', 'app-http')
  }
  const page = await service.listActivity()
  expect(page.entries).toHaveLength(1000)
  expect(page.entries[0]?.id).toBe(1005)
  expect(page.entries[999]?.id).toBe(6)
  expect(JSON.stringify(page)).not.toMatch(/secret|private|token|username|headers/u)
  expect(await readFile(configPath, 'utf8')).toBe(saved)
  const latest = page.entries[0]
  if (latest?.matchedRule) {
    latest.matchedRule.domain = 'changed.test'
  }
  expect((await service.listActivity({ limit: 1 })).entries[0]?.matchedRule?.domain).toBe(
    'example.com'
  )
  const cleared = await service.clearActivity()
  expect(cleared.epoch).not.toBe(page.epoch)
  expect(await service.listActivity()).toEqual({ entries: [], epoch: cleared.epoch })
  service.evaluate('https://allowed.test/', 'browser')
  expect((await service.listActivity()).entries[0]?.decision).toBe('allowed')
})

it('reloads persisted rules fail-closed and keeps old transfer updates out of cleared activity', async () => {
  const writer = createNetworkMonitorService({ configPath })
  const initial = await writer.getState()
  await writer.configure({ enabled: true, rules: [], expectedRevision: initial.revision })
  const reader = createNetworkMonitorService({ configPath })
  await reader.ready
  const first = reader.evaluate('https://example.com/private', 'terminal', { sessionId: 'pane-1' })
  expect(first?.activityId).toBe(1)
  reader.recordTransfer(1, { bytesSent: 7, bytesReceived: 11, connectionState: 'closed' })
  reader.recordTransfer(1, { bytesSent: 2, bytesReceived: 3, connectionState: 'open' })
  expect((await reader.listActivity()).entries[0]).toMatchObject({
    sessionId: 'pane-1',
    bytesSent: 7,
    bytesReceived: 11,
    connectionState: 'closed'
  })
  await reader.clearActivity()
  reader.evaluate('https://second.test/', 'agent')
  reader.recordTransfer(1, { bytesSent: 100, bytesReceived: 100, connectionState: 'closed' })
  expect((await reader.listActivity()).entries[0]).not.toHaveProperty('bytesSent')
  const current = await writer.getState()
  await writer.configure({
    enabled: true,
    rules: [{ domain: 'example.com', includeSubdomains: true }],
    expectedRevision: current.revision
  })
  await reader.reload()
  expect(reader.evaluate('https://child.example.com/', 'agent')?.decision).toBe('blocked')
  await writeFile(configPath, '{broken')
  expect((await reader.reload()).status).toBe('unavailable')
  expect(reader.evaluate('https://second.test/', 'agent')?.decision).toBe('unavailable')
})
