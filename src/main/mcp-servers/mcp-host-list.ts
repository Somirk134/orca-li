// Host MCP definitions preserve folder-bound credentials and per-agent/workspace selection.
import { createHash, randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { z } from 'zod'
import {
  freeMcpServerName,
  type McpServerInput,
  type McpServerDefinition
} from '../../shared/mcp-servers/mcp-server-definition'
import {
  ALL_MCP_SERVER_WORKSPACES,
  MCP_SERVER_AGENT_PATTERN,
  McpServerWorkspacesSchema,
  type McpAgentFiles,
  type McpFileAgent,
  type McpServer,
  type McpServerWorkspaces
} from '../../shared/mcp-servers/mcp-servers'
import { mcpServerDetailsOf, resolveMcpServerInput } from './mcp-server-details'
import {
  mcpServerCredentialsFingerprint,
  withSavedMcpServerHeaders
} from './mcp-server-credentials'
import {
  mcpServerSummary,
  mcpServerEntries,
  changeMcpServerEntries,
  readMcpServersSnapshot
} from './mcp-server-file'
import type { McpServerEntry } from './mcp-server-entry-extras'
import { classifyAddedMcpServer } from './oauth/mcp-server-owned-sign-in'
import { getProfileUserDataPath } from '../orca-profiles/profile-storage-paths'
import { McpServersError } from './mcp-servers-error'

/** `<userData>/mcp-servers`; the list is `.orca/bot-tools.json` inside, with its established storage filename. */
export const mcpHostListFolder = (): string => join(getProfileUserDataPath(), 'mcp-servers')

const AgentFilesSchema = z.record(z.string(), z.unknown())
const ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/
// An entry whose workspaces Orca can't read is on nowhere, never everywhere.
const NO_WORKSPACES: McpServerWorkspaces = { later: false, on: [], off: [] }

export type HostEntry = McpServerEntry & { id: string }

const gone = (): McpServersError =>
  new McpServersError('mcp_server_gone', 'This server is no longer on this host.')
const nameTaken = (name: string): McpServersError =>
  new McpServersError('mcp_server_name_taken', `This host already has a server named ${name}.`)

type ServerSettings = Pick<McpServer, 'agentsOff' | 'workspaces' | 'sharedProcess'>

function settingsOf(extras: Record<string, unknown>): ServerSettings {
  const agentsOff = Array.isArray(extras.agentsOff)
    ? extras.agentsOff.filter(
        (agent): agent is string =>
          typeof agent === 'string' && MCP_SERVER_AGENT_PATTERN.test(agent)
      )
    : []
  const workspaces =
    extras.workspaces === undefined
      ? ALL_MCP_SERVER_WORKSPACES
      : (McpServerWorkspacesSchema.safeParse(extras.workspaces).data ?? NO_WORKSPACES)
  return {
    agentsOff: [...new Set(agentsOff)],
    workspaces,
    sharedProcess: extras.sharedProcess === true
  }
}

function viewOf(entry: HostEntry, folder: string): McpServer {
  const { signIn, ...tool } = mcpServerSummary(entry.server, folder)
  return {
    ...settingsOf(entry.extras),
    id: entry.id,
    name: tool.name,
    detail: tool.detail,
    transport: 'url' in entry.server ? 'http' : 'command',
    remote: tool.remote,
    ...(signIn ? { signIn } : {})
  }
}

/** Every entry with a unique id; one missing or repeated (an edit outside Orca) gets a new one. */
function withIds(entries: readonly McpServerEntry[]): { entries: HostEntry[]; assigned: boolean } {
  const seen = new Set<string>()
  let assigned = false
  const out = entries.map((entry): HostEntry => {
    const id = entry.extras.id
    if (typeof id === 'string' && ID_PATTERN.test(id) && !seen.has(id)) {
      seen.add(id)
      return { ...entry, id }
    }
    assigned = true
    const fresh = randomUUID()
    seen.add(fresh)
    return { ...entry, id: fresh, extras: { ...entry.extras, id: fresh } }
  })
  return { entries: out, assigned }
}

export function changeHostEntries(
  folder: string,
  change: (entries: HostEntry[]) => HostEntry[],
  options?: Parameters<typeof changeMcpServerEntries>[2]
): Promise<void> {
  return changeMcpServerEntries(folder, (entries) => change(withIds(entries).entries), options)
}

type HostList = { entries: HostEntry[]; file: Readonly<Record<string, unknown>> }

export async function readHostEntries(folder: string): Promise<HostList> {
  const snapshot = await readMcpServersSnapshot(folder)
  const read = withIds(mcpServerEntries(snapshot))
  if (!read.assigned) {
    return { entries: read.entries, file: snapshot.file }
  }
  await changeHostEntries(folder, (entries) => entries)
  const saved = await readMcpServersSnapshot(folder)
  return { entries: withIds(mcpServerEntries(saved)).entries, file: saved.file }
}

/** The file's `agentFiles`: which agents' own MCP file the user let Orca keep its servers in. */
function agentFilesOf(file: Readonly<Record<string, unknown>>): McpAgentFiles {
  const stored = AgentFilesSchema.safeParse(file.agentFiles).data ?? {}
  const allowed = (agent: McpFileAgent): boolean => stored[agent] === true
  return { grok: allowed('grok'), cursor: allowed('cursor'), droid: allowed('droid') }
}

export async function entryById(folder: string, id: string): Promise<HostEntry> {
  const entry = (await readHostEntries(folder)).entries.find((candidate) => candidate.id === id)
  if (!entry) {
    throw gone()
  }
  return entry
}

/** The server as the write stored it: its credential id and sign-in are the file's, not the input's. */
export async function storedView(folder: string, id: string): Promise<McpServer> {
  return viewOf(await entryById(folder, id), folder)
}

/** The server's own settings and saved values, never its switches. */
function serverVersion(folder: string, server: McpServerDefinition): string {
  const credential = 'url' in server ? server.credential : undefined
  return createHash('sha256')
    .update(JSON.stringify(server))
    .update(mcpServerCredentialsFingerprint(folder, new Set(credential ? [credential] : [])))
    .digest('hex')
}

export async function listMcpServers(folder = mcpHostListFolder()): Promise<McpServer[]> {
  return (await readMcpHostList(folder)).servers
}

/** What mcpServers.list answers: the servers, and the agents whose own file Orca may keep them in. */
export async function readMcpHostList(
  folder = mcpHostListFolder()
): Promise<{ servers: McpServer[]; agentFiles: McpAgentFiles }> {
  const { entries, file } = await readHostEntries(folder)
  return { servers: entries.map((entry) => viewOf(entry, folder)), agentFiles: agentFilesOf(file) }
}

/** The user's consent, or its withdrawal, for Orca to keep its servers in `agent`'s own MCP file. */
export async function setMcpAgentFileAllowed(
  agent: McpFileAgent,
  allowed: boolean,
  folder = mcpHostListFolder()
): Promise<McpAgentFiles> {
  await changeHostEntries(folder, (entries) => entries, {
    topLevel: (file) => ({ ...file, agentFiles: { ...agentFilesOf(file), [agent]: allowed } })
  })
  return (await readMcpHostList(folder)).agentFiles
}

/**
 * Adds `given`, as a server Orca signs in to when its address asks for a sign-in. A name from a
 * paste that's taken gets a free one (`linear-2`); a name the user gave is refused instead.
 */
export async function addMcpServer(
  given: McpServerDefinition,
  { nameGiven, signal }: { nameGiven: boolean; signal?: AbortSignal },
  folder = mcpHostListFolder()
): Promise<McpServer> {
  const { server, signIn } = await classifyAddedMcpServer(given, signal)
  const id = randomUUID()
  await changeHostEntries(
    folder,
    (entries) => {
      const taken = new Set(entries.map((entry) => entry.server.name))
      if (nameGiven && taken.has(server.name)) {
        throw nameTaken(server.name)
      }
      const named = { ...server, name: freeMcpServerName(server.name, taken) }
      return [...entries, { server: named, extras: { id }, id }]
    },
    { credentials: signIn }
  )
  return storedView(folder, id)
}

/**
 * The editor's save; `version` is the one `mcpServerDetails` gave, so an edit to this server since
 * refuses. It covers only the server's own settings: a switch flipped meanwhile doesn't.
 */
export async function updateMcpServer(
  id: string,
  version: string,
  input: McpServerInput,
  { signal }: { signal?: AbortSignal } = {},
  folder = mcpHostListFolder()
): Promise<McpServer> {
  // Resolved against this read; the version check inside the write proves it still holds, so the
  // rename (which keeps a header server's credential id) and any new sign-in fit the stored entry.
  const before = await entryById(folder, id)
  const resolved = resolveMcpServerInput(input, withSavedMcpServerHeaders(folder, before.server))
  // A new address with no saved values is sorted as add sorts one: it may need Orca's sign-in.
  const newAddress =
    'url' in resolved &&
    !resolved.credential &&
    Object.keys(resolved.headers ?? {}).length === 0 &&
    !('url' in before.server && before.server.url === resolved.url)
  const { server, signIn } = newAddress
    ? await classifyAddedMcpServer(resolved, signal)
    : { server: resolved, signIn: undefined }
  await changeHostEntries(
    folder,
    (entries) => {
      const previous = entries.find((entry) => entry.id === id)
      if (!previous) {
        throw gone()
      }
      if (serverVersion(folder, previous.server) !== version) {
        throw new McpServersError(
          'mcp_server_stale',
          'This server changed since the editor opened. Reopen it before saving.'
        )
      }
      if (entries.some((entry) => entry !== previous && entry.server.name === input.name)) {
        throw nameTaken(input.name)
      }
      // Sharing one process is only for a command server; an HTTP replacement drops it.
      const { sharedProcess: _shared, ...extras } = previous.extras
      const next = 'url' in server ? { ...previous, server, extras } : { ...previous, server }
      return entries.map((entry) => (entry === previous ? next : entry))
    },
    { rename: { from: before.server.name, to: input.name }, credentials: signIn }
  )
  return storedView(folder, id)
}

/** Removing a server revokes its saved sign-in in the same file transaction. */
export async function removeMcpServer(id: string, folder = mcpHostListFolder()): Promise<void> {
  await changeHostEntries(folder, (entries) => {
    const entry = entries.find((candidate) => candidate.id === id)
    if (!entry) {
      throw gone()
    }
    return entries.filter((candidate) => candidate !== entry)
  })
}

/** Changes one server's extra keys inside the file's transaction, so concurrent switches don't drop each other. */
async function changeMcpServerExtras(
  id: string,
  change: (entry: HostEntry) => Record<string, unknown>,
  folder: string
): Promise<McpServer> {
  await changeHostEntries(folder, (entries) => {
    if (!entries.some((entry) => entry.id === id)) {
      throw gone()
    }
    return entries.map((entry) =>
      entry.id === id ? { ...entry, extras: { ...change(entry), id } } : entry
    )
  })
  return storedView(folder, id)
}

export function setMcpServerAgentEnabled(
  id: string,
  agent: string,
  enabled: boolean,
  folder = mcpHostListFolder()
): Promise<McpServer> {
  return changeMcpServerExtras(
    id,
    (entry) => {
      const off = settingsOf(entry.extras).agentsOff.filter((other) => other !== agent)
      return { ...entry.extras, agentsOff: enabled ? off : [...off, agent] }
    },
    folder
  )
}

export function setMcpServerWorkspaces(
  id: string,
  workspaces: McpServerWorkspaces,
  folder = mcpHostListFolder()
): Promise<McpServer> {
  return changeMcpServerExtras(id, (entry) => ({ ...entry.extras, workspaces }), folder)
}

export function setMcpServerSharedProcess(
  id: string,
  enabled: boolean,
  folder = mcpHostListFolder()
): Promise<McpServer> {
  return changeMcpServerExtras(
    id,
    (entry) => {
      if ('url' in entry.server) {
        throw new McpServersError(
          'mcp_server_not_command',
          'Only a server Orca starts with a command can share one process.'
        )
      }
      return { ...entry.extras, sharedProcess: enabled }
    },
    folder
  )
}

/** The editor's view: saved values masked, with the version its save must send. */
export async function mcpServerDetails(id: string, folder = mcpHostListFolder()) {
  const { server } = await entryById(folder, id)
  return { id, ...mcpServerDetailsOf(folder, server, serverVersion(folder, server)) }
}

/** Resolve health-check results keyed by server name to their stable ids. */
export async function mcpServerIdsByName(
  folder = mcpHostListFolder()
): Promise<Map<string, string>> {
  return new Map(
    (await readHostEntries(folder)).entries.map((entry) => [entry.server.name, entry.id])
  )
}
