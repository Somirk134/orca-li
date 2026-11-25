import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { _resetSecretStoreForTests, setSecretStore } from '../../shared/secure-storage/secret-store'

import {
  mcpServerCredentialsPath,
  commitMcpServerOAuth,
  newMcpServerCredentialId,
  readMcpServerCredential,
  readMcpServerOAuth,
  useMcpServerCredentialsRoot
} from './mcp-server-credentials'
import { readMcpServerDetails } from './mcp-server-details'
import { addMcpServer, updateMcpServer, type McpServersHome } from './mcp-server-host'
import {
  mcpServersPath,
  changeMcpServerServers,
  readMcpServerServers,
  readMcpServersSnapshot,
  writeMcpServerServers
} from './mcp-server-file'

const dirs: string[] = []
const tempDir = (prefix: string): string => {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  dirs.push(dir)
  return dir
}

beforeEach(() => {
  useMcpServerCredentialsRoot(tempDir('bot-tool-credentials-'))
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

const notion = { name: 'notion', url: 'https://mcp.notion.com/mcp' }
const SECRET = 'sk-live-secret-value'

describe("a bot's tools file", () => {
  it('keeps header values out of the file, sealed in the host store bound to the address', async () => {
    const folder = tempDir('bot-tools-file-')
    await writeMcpServerServers(folder, [{ ...notion, headers: { authorization: SECRET } }])
    const text = readFileSync(mcpServersPath(folder), 'utf8')
    expect(text).not.toContain(SECRET)
    const [server] = await readMcpServerServers(folder)
    expect(server).toMatchObject({ name: 'notion', url: notion.url })
    expect(server && 'headers' in server ? server.headers : undefined).toBeUndefined()
    const id = server && 'credential' in server ? server.credential : undefined
    expect(id).toBeTruthy()
    expect(readFileSync(mcpServerCredentialsPath(folder), 'utf8')).not.toContain(SECRET)
    expect(readMcpServerCredential(folder, id!)).toEqual({
      url: notion.url,
      headers: { authorization: SECRET }
    })
  })

  it('moves values an older Orca left inline the first time the file is read', async () => {
    const folder = tempDir('bot-tools-file-')
    mkdirSync(join(folder, '.orca'), { recursive: true })
    writeFileSync(
      mcpServersPath(folder),
      JSON.stringify({
        servers: [{ ...notion, transport: 'http', headers: { 'x-api-key': SECRET } }]
      })
    )
    const [server] = await readMcpServerServers(folder)
    expect(readFileSync(mcpServersPath(folder), 'utf8')).not.toContain(SECRET)
    const id = server && 'credential' in server ? server.credential : ''
    expect(readMcpServerCredential(folder, id!)?.headers).toEqual({ 'x-api-key': SECRET })
    // Read again: nothing left to move, the same credential stays.
    expect(await readMcpServerServers(folder)).toEqual([server])
  })

  it("drops a removed tool's saved values", async () => {
    const folder = tempDir('bot-tools-file-')
    await writeMcpServerServers(folder, [{ ...notion, headers: { authorization: SECRET } }])
    const [server] = await readMcpServerServers(folder)
    const id = server && 'credential' in server ? server.credential! : ''
    await changeMcpServerServers(folder, () => [])
    expect(readMcpServerCredential(folder, id)).toBeNull()
  })
})

const signedInNotion = async () => {
  const folder = tempDir('bot-tools-file-')
  const home: McpServersHome = {
    ownerId: 'bot',
    folder,
    signInFolder: folder,
    otherFolders: [],
    agent: 'droid'
  }
  const id = newMcpServerCredentialId()
  await addMcpServer(
    home,
    { ...notion, transport: 'http', credential: id },
    new Map([[id, { url: notion.url, signIn: true as const }]])
  )
  const tokens = { access_token: 'access', token_type: 'bearer' }
  commitMcpServerOAuth(folder, id, (current) => ({
    url: notion.url,
    grant: current!.grant + 1,
    record: { resource: notion.url, tokens }
  }))
  return { folder, home, id, tokens }
}

describe('an edited tool', () => {
  it('keeps its credential id, so a running chat’s relay address gets the new value', async () => {
    const folder = tempDir('bot-tools-file-')
    await writeMcpServerServers(folder, [{ ...notion, headers: { authorization: SECRET } }])
    const [before] = await readMcpServerServers(folder)
    const id = before && 'credential' in before ? before.credential! : ''
    await changeMcpServerServers(
      folder,
      (servers) =>
        servers.map(() => ({
          name: 'renamed',
          url: notion.url,
          headers: { authorization: 'rotated' }
        })),
      undefined,
      { from: 'notion', to: 'renamed' }
    )
    const [after] = await readMcpServerServers(folder)
    expect(after && 'credential' in after ? after.credential : null).toBe(id)
    expect(readMcpServerCredential(folder, id)?.headers).toEqual({ authorization: 'rotated' })
  })

  it('keeps its Orca sign-in when the editor saves it unchanged', async () => {
    const { folder, home, id, tokens } = await signedInNotion()
    const { version, server } = await readMcpServerDetails(folder, 'notion')

    await updateMcpServer(home, 'notion', version, {
      name: server.name,
      url: notion.url,
      transport: 'http',
      headers: []
    })

    const [after] = await readMcpServerServers(folder)
    expect(after && 'credential' in after ? after.credential : null).toBe(id)
    expect(readMcpServerOAuth(folder, id)?.record.tokens).toEqual(tokens)
  })

  it('keeps its Orca sign-in when a save adding a header row is refused', async () => {
    const { folder, home, id, tokens } = await signedInNotion()
    const { version } = await readMcpServerDetails(folder, 'notion')

    await expect(
      updateMcpServer(home, 'notion', version, {
        name: 'notion',
        url: notion.url,
        transport: 'http',
        headers: [{ key: 'x-extra', value: 'one' }]
      })
    ).rejects.toThrow('Orca signs in to this tool')

    const [after] = await readMcpServerServers(folder)
    expect(after && 'credential' in after ? after.credential : null).toBe(id)
    expect(readMcpServerOAuth(folder, id)?.record.tokens).toEqual(tokens)
  })

  it('drops saved header values the editor removed', async () => {
    const folder = tempDir('bot-tools-file-')
    const home: McpServersHome = {
      ownerId: 'bot',
      folder,
      signInFolder: folder,
      otherFolders: [],
      agent: 'droid'
    }
    await writeMcpServerServers(folder, [{ ...notion, headers: { authorization: SECRET } }])
    const [before] = await readMcpServerServers(folder)
    const id = before && 'credential' in before ? before.credential! : ''
    const { version, server } = await readMcpServerDetails(folder, 'notion')

    await updateMcpServer(home, 'notion', version, {
      name: server.name,
      url: notion.url,
      transport: 'http',
      headers: []
    })

    const [after] = await readMcpServerServers(folder)
    expect(after && 'credential' in after ? after.credential : undefined).toBeUndefined()
    expect(readMcpServerCredential(folder, id)).toBeNull()
  })
})

describe('saving a tool', () => {
  it('changes the editor version on a header-only edit, so a stale editor is refused', async () => {
    const folder = tempDir('bot-tools-file-')
    const tool = { ...notion, transport: 'http' as const }
    await writeMcpServerServers(folder, [{ ...tool, headers: { authorization: 'one' } }])
    const before = (await readMcpServersSnapshot(folder)).version
    await changeMcpServerServers(folder, () => [{ ...tool, headers: { authorization: 'two' } }])
    const after = (await readMcpServersSnapshot(folder)).version
    expect(after).not.toBe(before)
    await expect(
      changeMcpServerServers(
        folder,
        () => [{ ...tool, headers: { authorization: 'three' } }],
        before
      )
    ).rejects.toThrow('Tools changed')
  })

  // Windows ignores folder modes, and the atomic writer retries permission errors there.
  it.skipIf(process.platform === 'win32')(
    'leaves the saved values as they were when the file write throws',
    async () => {
      const folder = tempDir('bot-tools-file-')
      await writeMcpServerServers(folder, [
        { ...notion, url: 'https://old.test/mcp', headers: { authorization: 'old' } }
      ])
      const [server] = await readMcpServerServers(folder)
      const id = server && 'credential' in server ? server.credential! : ''
      chmodSync(join(folder, '.orca'), 0o500)
      try {
        await expect(
          changeMcpServerServers(folder, () => [
            { ...notion, url: 'https://new.test/mcp', headers: { authorization: 'new' } }
          ])
        ).rejects.toThrow()
      } finally {
        chmodSync(join(folder, '.orca'), 0o700)
      }
      expect(readMcpServerCredential(folder, id)).toEqual({
        url: 'https://old.test/mcp',
        headers: { authorization: 'old' }
      })
    }
  )
})
