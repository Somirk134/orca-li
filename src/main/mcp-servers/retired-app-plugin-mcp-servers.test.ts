import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { _resetSecretStoreForTests, setSecretStore } from '../../shared/secure-storage/secret-store'
import {
  botToolCredentialsPath,
  readBotToolCredential,
  useBotToolCredentialsRoot
} from '../bots/bot-tool-credentials'
import {
  readBotToolServers,
  readBotToolsSnapshot,
  writeBotToolServers
} from '../bots/bot-tools-file'
import { botToolsPath, botToolUrlOf } from '../bots/bot-tools-path'
import { botToolCredentialSource } from '../bots/tool-oauth/bot-tool-credential-source'
import { listMcpServers } from './mcp-host-list'
import { retireAppPluginMcpServers } from './retired-app-plugin-mcp-servers'

let root: string
let folder: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'retired-plugin-mcp-'))
  folder = join(root, 'profile', 'mcp-servers')
  useBotToolCredentialsRoot(join(root, 'credentials'))
  setSecretStore({
    isEncryptionAvailable: () => true,
    encryptString: (text) => Buffer.from(`sealed(${text})`, 'utf8'),
    decryptString: (cipher) => cipher.toString('utf8').replace(/^sealed\((.*)\)$/, '$1'),
    describeProtectionGap: () => null
  })
})

afterEach(() => {
  useBotToolCredentialsRoot(null)
  _resetSecretStoreForTests()
  rmSync(root, { recursive: true, force: true })
})

it('archives app-plugin definitions without exposing them to launches or relays, and retains sealed credentials through ordinary edits', async () => {
  const ordinary = { name: 'ordinary', command: 'ordinary-mcp', args: [] }
  const url = 'https://plugin.example/mcp'
  await writeBotToolServers(folder, [
    { name: 'plugin-http', url, headers: { authorization: 'archived-secret' } },
    ordinary
  ])
  const original = JSON.parse(readFileSync(botToolsPath(folder), 'utf8'))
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
    botToolsPath(folder),
    JSON.stringify({
      servers: [pluginHttp, ordinary, pluginCommand, brokenPlugin],
      agentFiles: { cursor: true },
      retiredAppPluginServers: [previouslyRetired]
    })
  )
  const credentialsBefore = readFileSync(botToolCredentialsPath(folder), 'utf8')

  // A live relay can ask before any list reader has performed the migration.
  expect(await botToolUrlOf(folder, pluginHttp.credential)).toBeNull()
  expect(
    await botToolCredentialSource()({
      host: 'local',
      folder,
      credentialId: pluginHttp.credential,
      signal: new AbortController().signal
    })
  ).toEqual({ kind: 'missing' })

  expect(await readBotToolServers(folder)).toEqual([ordinary])
  expect((await readBotToolsSnapshot(folder)).servers).toEqual([ordinary])
  expect((await listMcpServers(folder)).map((server) => server.name)).toEqual(['ordinary'])
  const migrated = JSON.parse(readFileSync(botToolsPath(folder), 'utf8'))
  expect(migrated.retiredAppPluginServers).toEqual([
    previouslyRetired,
    pluginHttp,
    pluginCommand,
    brokenPlugin
  ])
  expect(migrated.agentFiles).toEqual({ cursor: true })

  // Even a manually shared credential must survive removal of its last active reference.
  await writeBotToolServers(folder, [
    ordinary,
    { name: 'manual', url, credential: pluginHttp.credential }
  ])
  await writeBotToolServers(folder, [])
  const edited = readFileSync(botToolsPath(folder), 'utf8')
  expect(JSON.parse(edited)).toEqual({ ...migrated, servers: [] })
  expect(readFileSync(botToolCredentialsPath(folder), 'utf8')).toBe(credentialsBefore)
  expect(readBotToolCredential(folder, pluginHttp.credential)).toEqual({
    url,
    headers: { authorization: 'archived-secret' }
  })
  expect(await botToolUrlOf(folder, pluginHttp.credential)).toBeNull()
  expect(await listMcpServers(folder)).toEqual([])
  expect(readFileSync(botToolsPath(folder), 'utf8')).toBe(edited)
})

it('refuses an unreadable retirement archive without overwriting saved definitions', async () => {
  await writeBotToolServers(folder, [{ name: 'ordinary', command: 'ordinary-mcp', args: [] }])
  const malformed = JSON.stringify({
    servers: [{ name: 'plugin-command', command: 'plugin-mcp', plugin: null }],
    retiredAppPluginServers: { preserved: 'unknown older format' }
  })
  writeFileSync(botToolsPath(folder), malformed)

  await expect(readBotToolServers(folder)).rejects.toThrow('tools file is invalid')
  expect(readFileSync(botToolsPath(folder), 'utf8')).toBe(malformed)
})

it('refuses a stale retirement write without replacing a concurrent MCP edit', async () => {
  const ordinary = { name: 'ordinary', command: 'ordinary-mcp', args: [] }
  await writeBotToolServers(folder, [ordinary])
  const earlier = {
    servers: [{ name: 'plugin-command', command: 'plugin-mcp', plugin: { key: 'old' } }]
  }
  const current = readFileSync(botToolsPath(folder), 'utf8')

  expect(() =>
    retireAppPluginMcpServers(botToolsPath(folder), JSON.stringify(earlier), earlier)
  ).toThrow('MCP servers changed')
  expect(readFileSync(botToolsPath(folder), 'utf8')).toBe(current)
  expect(await readBotToolServers(folder)).toEqual([ordinary])
})
