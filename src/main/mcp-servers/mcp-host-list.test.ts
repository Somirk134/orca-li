import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { _resetSecretStoreForTests, setSecretStore } from '../../shared/secure-storage/secret-store'
import { readMcpServerCredential, useMcpServerCredentialsRoot } from './mcp-server-credentials'
import { mcpServersPath, changeMcpServerServers } from './mcp-server-file'
import {
  addMcpServer,
  listMcpServers,
  mcpServerDetails,
  readMcpHostList,
  setMcpAgentFileAllowed,
  setMcpServerAgentEnabled,
  setMcpServerWorkspaces,
  updateMcpServer
} from './mcp-host-list'

const SECRET = 'sk-live-secret-value'
const dirs: string[] = []
const tempDir = (prefix: string): string => {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  dirs.push(dir)
  return dir
}
const stored = (folder: string) => JSON.parse(readFileSync(mcpServersPath(folder), 'utf8'))

beforeEach(() => {
  useMcpServerCredentialsRoot(tempDir('mcp-host-credentials-'))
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
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe("a host's MCP server list", () => {
  it('keeps each server’s id, agents and workspaces and the agent-file consent through edits, and header values sealed', async () => {
    const folder = tempDir('mcp-host-list-')
    const added = await addMcpServer(
      {
        name: 'sentry',
        url: 'https://mcp.sentry.dev/mcp',
        transport: 'http',
        headers: { authorization: SECRET }
      },
      { nameGiven: true },
      folder
    )
    await setMcpServerAgentEnabled(added.id, 'grok', false, folder)
    await setMcpAgentFileAllowed('cursor', true, folder)
    const { version } = await mcpServerDetails(added.id, folder)
    // A switch flipped while the editor is open doesn't make its save stale.
    const workspaces = { later: false, on: ['repo-1', 'folder:notes'], off: ['repo-2'] }
    await setMcpServerWorkspaces(added.id, workspaces, folder)
    // A bot-tools write that knows nothing of these keys keeps them.
    await changeMcpServerServers(folder, (servers) => [...servers])
    const updated = await updateMcpServer(
      added.id,
      version,
      {
        name: 'sentry-work',
        url: 'https://mcp.sentry.dev/mcp',
        transport: 'http',
        headers: [{ key: 'authorization', keep: true }]
      },
      {},
      folder
    )

    // The answer is the stored row: its headers went to the store, so the relay signs it in.
    expect(updated.remote).toBe(false)
    expect(await listMcpServers(folder)).toEqual([
      expect.objectContaining({
        id: added.id,
        name: 'sentry-work',
        agentsOff: ['grok'],
        workspaces,
        sharedProcess: false
      })
    ])
    expect((await readMcpHostList(folder)).agentFiles).toEqual({
      grok: false,
      cursor: true,
      droid: false
    })
    const [entry] = stored(folder).servers
    expect(JSON.stringify(stored(folder))).not.toContain(SECRET)
    expect(readMcpServerCredential(folder, entry.credential)?.headers).toEqual({
      authorization: SECRET
    })
  })

  it('gives a hand-edited entry an id once, and a server whose workspaces it can’t read is on nowhere', async () => {
    const folder = tempDir('mcp-host-list-')
    mkdirSync(join(folder, '.orca'), { recursive: true })
    writeFileSync(
      mcpServersPath(folder),
      JSON.stringify({
        servers: [
          { name: 'pg', command: 'npx', args: ['server-postgres'], workspaces: { later: 'yes' } },
          { name: 'docs', command: 'docs-mcp', args: [] }
        ]
      })
    )

    const [pg, docs] = await listMcpServers(folder)
    expect(pg?.workspaces).toEqual({ later: false, on: [], off: [] })
    expect(docs?.workspaces).toEqual({ later: true, on: [], off: [] })
    expect(stored(folder).servers.map((server: { id: string }) => server.id)).toEqual([
      pg?.id,
      docs?.id
    ])
    expect((await listMcpServers(folder)).map((server) => server.id)).toEqual([pg?.id, docs?.id])
  })
})
