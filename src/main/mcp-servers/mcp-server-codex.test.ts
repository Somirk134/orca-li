import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { _resetSecretStoreForTests, setSecretStore } from '../../shared/secure-storage/secret-store'
import { McpLaunchTools } from './mcp-launch-tools'
import {
  commitMcpServerOAuth,
  newMcpServerCredentialId,
  useMcpServerCredentialsRoot
} from './mcp-server-credentials'
import { codexMcpServersThreadConfig } from './mcp-server-codex'
import { addMcpServer, mcpServerProblems, type McpServersHome } from './mcp-server-host'

const relay = { grant: async () => ({ origin: 'http://127.0.0.1:1', token: 'token' }) }
const bot = { ownerId: 'bot', folder: '/bot', agent: 'codex' }

const dirs: string[] = []
const tempDir = (prefix: string): string => {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  dirs.push(dir)
  return dir
}
afterEach(() => {
  useMcpServerCredentialsRoot(null)
  _resetSecretStoreForTests()
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('codexMcpServersThreadConfig', () => {
  it("leaves out a url server named like the owner's stdio server, since Codex would merge the two", async () => {
    const tools = await McpLaunchTools.for(relay, bot, [
      { name: 'notion', url: 'https://mcp.notion.com/mcp' },
      { name: 'docs', command: 'npx', args: ['docs-mcp'] }
    ])

    expect(codexMcpServersThreadConfig(tools, ['notion', 'docs'])).toEqual({
      'mcp_servers.docs.command': 'npx',
      'mcp_servers.docs.args': ['docs-mcp']
    })
  })
})

describe('mcpServerProblems on Codex', () => {
  it("fails each url tool named like the owner's stdio server, even one Orca signs in to, without starting Codex", async () => {
    useMcpServerCredentialsRoot(tempDir('bot-tool-credentials-'))
    setSecretStore({
      isEncryptionAvailable: () => true,
      encryptString: (text) => Buffer.from(text, 'utf8'),
      decryptString: (cipher) => cipher.toString('utf8'),
      describeProtectionGap: () => null
    })
    const folder = tempDir('bot-folder-')
    const accountHome = tempDir('codex-home-')
    const cli: McpServersHome = {
      ownerId: 'bot',
      folder,
      signInFolder: folder,
      otherFolders: [],
      agent: 'codex',
      command: join(folder, 'no-codex-here'),
      prefixArgs: [],
      env: {},
      accountHome
    }
    const notion = 'https://mcp.notion.com/mcp'
    const id = newMcpServerCredentialId()
    await addMcpServer(
      cli,
      { name: 'notion', url: notion, transport: 'http', credential: id },
      new Map([[id, { url: notion, signIn: true as const }]])
    )
    commitMcpServerOAuth(folder, id, (current) => ({
      url: notion,
      grant: current!.grant + 1,
      record: { resource: notion, tokens: { access_token: 'access', token_type: 'bearer' } }
    }))
    await addMcpServer(cli, {
      name: 'linear',
      url: 'https://mcp.linear.app/mcp',
      transport: 'http'
    })
    writeFileSync(
      join(accountHome, 'config.toml'),
      '[mcp_servers.notion]\ncommand = "npx"\n\n[mcp_servers.linear]\ncommand = "npx"\n'
    )

    const taken = (name: string) => ({
      kind: 'failed',
      detail: expect.stringContaining(`Codex already has a local tool named ${name}`)
    })
    expect(await mcpServerProblems(cli)).toEqual({
      notion: taken('notion'),
      linear: taken('linear')
    })
  })
})
