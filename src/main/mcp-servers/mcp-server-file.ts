import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { writeFileAtomicallyIfUnchanged } from '../filesystem/atomic-file-publication'
import { retiredAppPluginMcpCredentialIds } from './retired-app-plugin-mcp-servers'
import {
  mcpServerDetail,
  type McpServerSummary,
  type McpServerDefinition
} from '../../shared/mcp-servers/mcp-server-definition'

import { advanceMcpServersEpoch, mcpServersEpoch, mcpServersRevision } from './mcp-server-revision'

import { mcpServersPath } from './mcp-server-path'
import { credentialsOf, readRawSnapshot, type McpServersSnapshot } from './mcp-server-snapshot'
import { mcpServerEntryExtras, type McpServerEntry } from './mcp-server-entry-extras'
import {
  mcpServerCredentialsTransaction,
  changeMcpServerCredentials,
  commitMcpServerOAuth,
  newMcpServerCredentialId,
  readMcpServerCredential,
  readMcpServerOAuth,
  type McpServerCredential
} from './mcp-server-credentials'

/** A credential saved with a tools change: saved or sourced headers, or a new Orca sign-in. */
export type McpServerNewCredential = McpServerCredential | { url: string; signIn: true }
import { revokeMcpServerSignIns } from './oauth/mcp-server-oauth-revoke'
import { mcpServerSignInState } from './oauth/mcp-server-oauth-tokens'

const stale = () =>
  new Error('Tools changed since this editor opened. Close and reopen it before saving.')

export { mcpServersPath }

export type { McpServersSnapshot } from './mcp-server-snapshot'

const hasInlineHeaders = (server: McpServerDefinition): boolean =>
  'url' in server && Object.keys(server.headers ?? {}).length > 0

/** Each server with its extra keys; `file.servers` and `servers` list the same entries in order. */
export const mcpServerEntries = (snapshot: McpServersSnapshot): McpServerEntry[] =>
  snapshot.servers.map((server, i) => ({
    server,
    extras: mcpServerEntryExtras(snapshot.file.servers[i])
  }))

/**
 * Writes `entries`, moving any header values into the host's credential store. An entry's `extras`
 * replaces its server's kept extra keys; without them they carry over from its previous entry.
 */
function writeServers(
  folder: string,
  snapshot: McpServersSnapshot,
  entries: readonly McpServerChange[],
  rename?: { from: string; to: string },
  credentials: ReadonlyMap<string, McpServerNewCredential> = new Map()
): void {
  const added = new Map<string, McpServerCredential>()
  // New sign-ins start signed out, created with the file write and rolled back with it.
  const signIns = new Map<string, string>()
  for (const [id, credential] of credentials) {
    if ('signIn' in credential) {
      signIns.set(id, credential.url)
    } else {
      added.set(id, credential)
    }
  }
  const stored = entries.map(({ server, extras }): Record<string, unknown> => {
    const previous = snapshot.file.servers.find(
      (entry) => entry.name === (rename?.to === server.name ? rename.from : server.name)
    )
    const unknown = mcpServerEntryExtras(extras ?? previous)
    if (!('url' in server)) {
      return { ...unknown, ...server }
    }
    const { headers, credential, ...rest } = server
    const signIn = credential ? readMcpServerOAuth(folder, credential) : null
    if (signIn && signIn.url !== server.url) {
      // A new address is another app to sign in to: the old sign-in goes, and a new one starts out.
      const id = newMcpServerCredentialId()
      signIns.set(id, server.url)
      return { ...unknown, ...rest, credential: id }
    }
    if (headers && Object.keys(headers).length > 0) {
      // The same id across edits keeps a running chat's relay address working with the new values.
      const previousId = typeof previous?.credential === 'string' ? previous.credential : undefined
      const id = credential ?? previousId ?? newMcpServerCredentialId()
      added.set(id, { url: server.url, headers })
      return { ...unknown, ...rest, credential: id }
    }
    return { ...unknown, ...rest, ...(credential ? { credential } : {}) }
  })
  const kept = new Set([
    ...stored.flatMap((server) =>
      typeof server.credential === 'string' ? [server.credential] : []
    ),
    ...retiredAppPluginMcpCredentialIds(snapshot.file)
  ])
  const removed = new Set([...credentialsOf(snapshot.servers)].filter((id) => !kept.has(id)))
  const replaced = new Map(
    [...added.keys()].flatMap((id) => {
      const saved = readMcpServerCredential(folder, id)
      return saved ? [[id, saved] as const] : []
    })
  )
  // The file still names the old values when its write fails: put them back, drop only new ids
  // and the sign-ins this write created.
  const created: string[] = []
  const rollBack = () => {
    changeMcpServerCredentials(
      folder,
      replaced,
      new Set([...added.keys()].filter((id) => !replaced.has(id)))
    )
    for (const id of created) {
      commitMcpServerOAuth(folder, id, () => null)
    }
  }
  // Publishes every value or throws having written none, so a refusal has nothing to roll back.
  changeMcpServerCredentials(folder, added)
  let written: boolean
  try {
    for (const [id, url] of signIns) {
      const entry = commitMcpServerOAuth(folder, id, (current) =>
        current ? undefined : { url, grant: 0, record: { resource: url } }
      )
      if (!entry) {
        throw new Error('The MCP server credentials changed in another Orca. Try again.')
      }
      created.push(id)
    }
    written = writeFileAtomicallyIfUnchanged(
      mcpServersPath(folder),
      snapshot.text,
      `${JSON.stringify({ ...snapshot.file, servers: stored }, null, 2)}\n`,
      // Older files hold header values inline: an earlier copy is never kept beside it.
      { mode: 0o600, credential: true }
    )
  } catch (error) {
    rollBack()
    throw error
  }
  if (!written) {
    rollBack()
    throw stale()
  }
  revokeMcpServerSignIns(changeMcpServerCredentials(folder, new Map(), removed))
}

/** The file as it stands; header values an older Orca left inline move to the credential store first. */
async function readMigratedSnapshot(folder: string): Promise<McpServersSnapshot> {
  const snapshot = await readRawSnapshot(folder)
  if (!snapshot.servers.some(hasInlineHeaders)) {
    return snapshot
  }
  await mkdir(dirname(mcpServersPath(folder)), { recursive: true })
  writeServers(folder, snapshot, mcpServerEntries(snapshot))
  return readRawSnapshot(folder)
}

export function readMcpServersSnapshot(folder: string): Promise<McpServersSnapshot> {
  return mcpServerCredentialsTransaction(folder, () => readMigratedSnapshot(folder))
}

export async function readMcpServerServers(folder: string): Promise<McpServerDefinition[]> {
  return (await readMcpServersSnapshot(folder)).servers
}

/**
 * `credentials` are saved with the change, for servers that name them: headers from a source, or a
 * new signed-out sign-in (`{ url, signIn: true }`) for a tool Orca signs in to.
 */
export function changeMcpServerServers(
  folder: string,
  change: (servers: McpServerDefinition[]) => McpServerDefinition[],
  expectedVersion?: string,
  rename?: { from: string; to: string },
  credentials?: ReadonlyMap<string, McpServerNewCredential>
): Promise<void> {
  const changeServers = (entries: McpServerEntry[]) =>
    change(entries.map((entry) => entry.server)).map((server) => ({ server }))
  return changeMcpServerEntries(folder, changeServers, { expectedVersion, rename, credentials })
}

/** A server to write; with `extras`, they replace the ones its entry kept. */
type McpServerChange = { server: McpServerDefinition; extras?: Record<string, unknown> }

/** As `changeMcpServerServers`; the change can also set each server's extra keys, and `topLevel`
 *  the file's own keys beside `servers`. */
export function changeMcpServerEntries(
  folder: string,
  change: (entries: McpServerEntry[]) => McpServerChange[],
  {
    expectedVersion,
    rename,
    credentials,
    topLevel
  }: {
    expectedVersion?: string
    rename?: { from: string; to: string }
    credentials?: ReadonlyMap<string, McpServerNewCredential>
    topLevel?: (file: Readonly<Record<string, unknown>>) => Record<string, unknown>
  } = {}
): Promise<void> {
  return mcpServerCredentialsTransaction(folder, async () => {
    const snapshot = await readMigratedSnapshot(folder)
    if (expectedVersion !== undefined && expectedVersion !== snapshot.version) {
      throw stale()
    }
    const entries = change(mcpServerEntries(snapshot))
    const file = topLevel ? { ...topLevel(snapshot.file), servers: snapshot.file.servers } : null
    await mkdir(dirname(mcpServersPath(folder)), { recursive: true })
    writeServers(folder, file ? { ...snapshot, file } : snapshot, entries, rename, credentials)
    advanceMcpServersEpoch(folder)
  })
}

/** The revision a launch would read now; concurrent asks for one folder share a read. */
const revisionReads = new Map<string, Promise<string>>()
export function currentMcpServersRevision(folder: string): Promise<string> {
  const running = revisionReads.get(folder)
  if (running) {
    return running
  }
  const epoch = mcpServersEpoch(folder)
  const read = readMcpServersSnapshot(folder)
    .then((snapshot) => mcpServersRevision(snapshot.version, epoch))
    .finally(() => revisionReads.delete(folder))
  revisionReads.set(folder, read)
  return read
}

export async function writeMcpServerServers(
  folder: string,
  servers: readonly McpServerDefinition[]
): Promise<void> {
  await changeMcpServerServers(folder, () => [...servers])
}

export function mcpServerSummary(server: McpServerDefinition, folder: string): McpServerSummary {
  const signIn =
    'url' in server && server.credential
      ? mcpServerSignInState({ folder, credentialId: server.credential })
      : null
  return {
    name: server.name,
    detail: mcpServerDetail(server),
    remote: 'url' in server && !server.credential,
    ...(signIn ? { signIn } : {})
  }
}
