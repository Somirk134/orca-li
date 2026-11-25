// Which of MCP servers Orca signs in to: a new address is sorted by what it answers, and a tool
// that has Orca's sign-in is found by name for Connect and its status.
import { hostname } from 'node:os'
import type {
  McpServerSummary,
  McpServerDefinition
} from '../../../shared/mcp-servers/mcp-server-definition'
import {
  mcpServerSignInFailureWords,
  type McpServerSignInFailure,
  type McpServerSignInProgress
} from '../../../shared/mcp-servers/mcp-server-sign-in'
import { newMcpServerCredentialId, readMcpServerOAuth } from '../mcp-server-credentials'
import {
  mcpServerSummary,
  readMcpServerServers,
  type McpServerNewCredential
} from '../mcp-server-file'
import { addMcpServer, type McpServersHome } from '../mcp-server-host'
import type { RpcCallerIdentity } from '../../runtime/rpc/callers/rpc-caller-identity'
import { discoverMcpServerAuth } from './mcp-server-oauth-discovery'
import { McpServerSignInError, discoveryOptions, type McpServerOAuthKey } from './mcp-server-oauth'
import { mcpServerSignInProgress, connectMcpServerSignIn } from './mcp-server-sign-in-flows'

/**
 * A new tool as it should be added: an address that needs a sign-in gets a credential id Orca signs
 * in under (`signIn`, the credential to add with it). One with saved values, or that answers without a sign-in, is added as given.
 * Throws, in the host's words, when the address can't be used.
 */
export async function classifyAddedMcpServer(
  server: McpServerDefinition,
  signal?: AbortSignal
): Promise<{ server: McpServerDefinition; signIn?: ReadonlyMap<string, McpServerNewCredential> }> {
  const sorted = await sortAddedMcpServer(server, signal)
  if ('failure' in sorted) {
    throw new Error(mcpServerSignInMessage(sorted.failure))
  }
  return sorted
}

/** As `classifyAddedMcpServer`, answering why an address can't be used instead of throwing. */
export async function sortAddedMcpServer(
  server: McpServerDefinition,
  signal?: AbortSignal
): Promise<
  | { server: McpServerDefinition; signIn?: ReadonlyMap<string, McpServerNewCredential> }
  | { failure: 'unsupported' | 'unavailable' }
> {
  if (!('url' in server) || server.credential || Object.keys(server.headers ?? {}).length > 0) {
    return { server }
  }
  const need = await discoverMcpServerAuth(server.url, discoveryOptions(signal))
  if (need.kind === 'none') {
    return { server }
  }
  if (need.kind === 'oauth') {
    const id = newMcpServerCredentialId()
    // The tools file and the signed-out sign-in are written in one transaction.
    return {
      server: { ...server, credential: id },
      signIn: new Map([[id, { url: server.url, signIn: true }]])
    }
  }
  return { failure: need.kind }
}

/** Adds `given` to the workspace, as Orca's own sign-in tool when its address needs a sign-in. */
export async function addSortedMcpServer(
  cli: McpServersHome,
  given: McpServerDefinition,
  signal?: AbortSignal
): Promise<McpServerSummary> {
  const { server, signIn } = await classifyAddedMcpServer(given, signal)
  await addMcpServer(cli, server, signIn)
  return mcpServerSummary(server, cli.folder)
}

/** The tool's sign-in, when Orca signs in to it; null for any other tool. */
export async function ownedSignInKey(
  folder: string,
  name: string
): Promise<McpServerOAuthKey | null> {
  const server = (await readMcpServerServers(folder)).find((entry) => entry.name === name)
  if (!server || !('url' in server) || !server.credential) {
    return null
  }
  return readMcpServerOAuth(folder, server.credential)
    ? { folder, credentialId: server.credential }
    : null
}

/** The host's words for a failure, for the CLI and any client that shows the host's message. */
export function mcpServerSignInMessage(code: McpServerSignInFailure): string {
  return mcpServerSignInFailureWords(code, hostname())
}

/** What an Orca from before `mcpServers.signIn.*` is told for a tool Orca signs in to: no CLI sign-in instead. */
export const MCP_SERVER_SIGN_IN_NEEDS_UPDATE = 'Update Orca on this device to sign in to this app.'

/**
 * Connect for a tool Orca signs in to; null for any other tool. The browser opens on this computer,
 * so only a caller here (its desktop window or CLI) can use it; another device signs in through
 * `mcpServers.signIn.*`, so one calling this is an older Orca.
 */
export async function connectOwnedMcpServer(
  folder: string,
  name: string,
  { caller }: { caller?: RpcCallerIdentity }
): Promise<{ attemptId: string; authorizationOrigin: string } | null> {
  const key = await ownedSignInKey(folder, name)
  if (!key) {
    return null
  }
  if (caller?.kind !== 'local-cli' && caller?.kind !== 'desktop') {
    throw new Error(MCP_SERVER_SIGN_IN_NEEDS_UPDATE)
  }
  try {
    return await connectMcpServerSignIn(key)
  } catch (error) {
    throw error instanceof McpServerSignInError
      ? new Error(mcpServerSignInMessage(error.code))
      : error
  }
}

// The legacy watch's words for a Connect Orca runs itself, so either kind of tool reads the same.
const LEGACY_STATUS = { idle: 'none', waiting: 'pending', done: 'done', failed: 'failed' } as const

/** How a tool Orca signs in to stands, in the legacy words and in full; null for any other tool. */
export async function ownedMcpServerSignInStatus(
  folder: string,
  name: string
): Promise<{ status: string; progress: McpServerSignInProgress } | null> {
  const key = await ownedSignInKey(folder, name)
  if (!key) {
    return null
  }
  const progress = mcpServerSignInProgress(key)
  return { status: LEGACY_STATUS[progress.state], progress }
}
