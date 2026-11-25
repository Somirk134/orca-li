import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { _resetSecretStoreForTests, setSecretStore } from '../../shared/secure-storage/secret-store'
import {
  mcpServerCredentialsPath,
  readMcpServerCredential,
  useMcpServerCredentialsRoot
} from './mcp-server-credentials'
import {
  readMcpServerServers,
  readMcpServersSnapshot,
  writeMcpServerServers
} from './mcp-server-file'
import { mcpServersPath, mcpServerUrlOf } from './mcp-server-path'
import { mcpServerCredentialSource } from './oauth/mcp-server-credential-source'
import { listMcpServers } from './mcp-host-list'
import { retireAppPluginMcpServers } from './retired-app-plugin-mcp-servers'

let root: string
let folder: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'retired-plugin-mcp-'))
  folder = join(root, 'profile', 'mcp-servers')
  useMcpServerCredentialsRoot(join(root, 'credentials'))
  setSecretStore({
    isEncryptionAvailable: () => true,
    encryptString: (text) => Buffer.from(`sealed(${text})`, 'utf8'),
    decryptString: (cipher) => cipher.toString('utf8').replace(/^sealed\((.*)\)$/, '$1'),
    describeProtectionGap: () => null
  })
})

afterEach(() => {
  useMcpServerCredentialsRoot(null)
  _resetSecretStoreForTests()
  rmSync(root, { recursive: true, force: true })
})

it('archives app-plugin definitions without exposing them to launches or relays, and retains sealed credentials through ordinary edits', async () => {
  const ordinary = { name: 'ordinary', command: 'ordinary-mcp', args: [] }
  const url = 'https://plugin.example/mcp'
  await writeMcpServerServers(folder, [
    { name: 'plugin-http', url, headers: { authorization: 'archived-secret' } },
    ordinary
  ])
  const original = JSON.parse(readFileSync(mcpServersPath(folder), 'utf8'))
  const pluginHttp = {
    ...original.servers[0],
    plugin: { key: 'retired-plugin', server: 'http', name: 'Retired plugin' },
    workspaces: { later: true, on: [], off: [] }
  }
  const pluginCommand = {
    name: 'plugin-command',
    command: '/retired-plugin/bin/mcp',
    args: ['serve'],
    env: { CONFIG: 'saved' },
    plugin: { key: 'retired-plugin', server: 'command', name: 'Retired plugin' }
  }
  const previouslyRetired = { name: 'older-plugin', command: 7, plugin: { key: 'older' } }
  const brokenPlugin = { name: 'broken-plugin', command: 7, plugin: null }
  writeFileSync(
    mcpServersPath(folder),
    JSON.stringify({
      servers: [pluginHttp, ordinary, pluginCommand, brokenPlugin],
      agentFiles: { cursor: true },
      retiredAppPluginServers: [previouslyRetired]
    })
  )
  const credentialsBefore = readFileSync(mcpServerCredentialsPath(folder), 'utf8')

  // A live relay can ask before any list reader has performed the migration.
  expect(await mcpServerUrlOf(folder, pluginHttp.credential)).toBeNull()
  expect(
    await mcpServerCredentialSource()({
      host: 'local',
      folder,
      credentialId: pluginHttp.credential,
      signal: new AbortController().signal
    })
  ).toEqual({ kind: 'missing' })

  expect(await readMcpServerServers(folder)).toEqual([ordinary])
  expect((await readMcpServersSnapshot(folder)).servers).toEqual([ordinary])
  expect((await listMcpServers(folder)).map((server) => server.name)).toEqual(['ordinary'])
  const migrated = JSON.parse(readFileSync(mcpServersPath(folder), 'utf8'))
  expect(migrated.retiredAppPluginServers).toEqual([
    previouslyRetired,
    pluginHttp,
    pluginCommand,
    brokenPlugin
  ])
  expect(migrated.agentFiles).toEqual({ cursor: true })

  // Even a manually shared credential must survive removal of its last active reference.
  await writeMcpServerServers(folder, [
    ordinary,
    { name: 'manual', url, credential: pluginHttp.credential }
  ])
  await writeMcpServerServers(folder, [])
  const edited = readFileSync(mcpServersPath(folder), 'utf8')
  expect(JSON.parse(edited)).toEqual({ ...migrated, servers: [] })
  expect(readFileSync(mcpServerCredentialsPath(folder), 'utf8')).toBe(credentialsBefore)
  expect(readMcpServerCredential(folder, pluginHttp.credential)).toEqual({
    url,
    headers: { authorization: 'archived-secret' }
  })
  expect(await mcpServerUrlOf(folder, pluginHttp.credential)).toBeNull()
  expect(await listMcpServers(folder)).toEqual([])
  expect(readFileSync(mcpServersPath(folder), 'utf8')).toBe(edited)
})

it('refuses an unreadable retirement archive without overwriting saved definitions', async () => {
  await writeMcpServerServers(folder, [{ name: 'ordinary', command: 'ordinary-mcp', args: [] }])
  const malformed = JSON.stringify({
    servers: [{ name: 'plugin-command', command: 'plugin-mcp', plugin: null }],
    retiredAppPluginServers: { preserved: 'unknown older format' }
  })
  writeFileSync(mcpServersPath(folder), malformed)

  await expect(readMcpServerServers(folder)).rejects.toThrow(/file is invalid/)
  expect(readFileSync(mcpServersPath(folder), 'utf8')).toBe(malformed)
})

it('refuses a stale retirement write without replacing a concurrent MCP edit', async () => {
  const ordinary = { name: 'ordinary', command: 'ordinary-mcp', args: [] }
  await writeMcpServerServers(folder, [ordinary])
  const earlier = {
    servers: [{ name: 'plugin-command', command: 'plugin-mcp', plugin: { key: 'old' } }]
  }
  const current = readFileSync(mcpServersPath(folder), 'utf8')

  expect(() =>
    retireAppPluginMcpServers(mcpServersPath(folder), JSON.stringify(earlier), earlier)
  ).toThrow('MCP servers changed')
  expect(readFileSync(mcpServersPath(folder), 'utf8')).toBe(current)
  expect(await readMcpServerServers(folder)).toEqual([ordinary])
})
