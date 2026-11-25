/** Injected session identity resolves the orchestration caller without guessing a terminal. Valid only on the same host/user: refuse claims across SSH, pairing or WSL, and omit it from SSH passthrough. */
import { ORCA_SESSION_ADDRESS_PREFIX } from '../../identity/orca-session-address-prefix'
import { isStructuredWorkerHandle } from '../../../orchestration/workers/structured-worker-handle'

export const ORCA_AGENT_SESSION_ID_ENV = 'ORCA_AGENT_SESSION_ID'

/** The reservation token distinguishes its live child from a process that reused the PID. */
export const ORCA_AGENT_SESSION_SPAWN_TOKEN_ENV = 'ORCA_AGENT_SESSION_SPAWN_TOKEN'

/** Set per session by a tool process several chats share, which can't carry any one chat's identity:
 *  Orca's CLI trades it with this host for that session's identity once per command. */
export const ORCA_AGENT_SESSION_TOOL_TOKEN_ENV = 'ORCA_AGENT_SESSION_TOOL_TOKEN'

/** Where Orca publishes each session of a shared tool process: the variable that names the tool's
 *  session, the process's home (and its default) and the folder under it. A file requiring authority carries a marker, so
 *  Orca's CLI refuses a tool whose token never arrived. */
export const SHARED_TOOL_PROCESS_SESSION_FILES = [
  {
    // A delegated subagent and the rest of a compressed turn get a new session id; the chat id stays.
    sessionIdEnvs: ['HERMES_SESSION_ID', 'HERMES_SESSION_CHAT_ID'],
    homeEnv: 'HERMES_HOME',
    defaultHome: '.hermes',
    dir: 'orca-sessions'
  }
] as const
/** The session ids Orca writes and reads as file names. */
export const SHARED_TOOL_PROCESS_SESSION_ID_PATTERN = '[A-Za-z0-9_-][A-Za-z0-9_.-]{0,199}'
/** Set in a session's published file requiring relay authority; never an environment name, so it is never injected. */
export const SHARED_TOOL_PROCESS_AUTHORITY_FIELD = 'orcaBot'

/** A session's key to Orca's MCP relay. */
export const MCP_SERVER_TOKEN_ENV = 'ORCA_MCP_SERVERS_TOKEN'
export const LEGACY_MCP_SERVER_TOKEN_ENV = 'ORCA_BOT_TOOLS_TOKEN'

/** What names the calling chat: a process other chats share must never carry one chat's. */
export const CALLER_IDENTITY_ENV: readonly string[] = [
  ORCA_AGENT_SESSION_ID_ENV,
  'ORCA_TERMINAL_HANDLE',
  MCP_SERVER_TOKEN_ENV,
  LEGACY_MCP_SERVER_TOKEN_ENV
]

export function readInjectedMcpServerToken(
  env: Readonly<Record<string, string | undefined>> = process.env
): string | undefined {
  return env[MCP_SERVER_TOKEN_ENV]?.trim() || env[LEGACY_MCP_SERVER_TOKEN_ENV]?.trim() || undefined
}

export function readInjectedAgentSessionId(
  env: Readonly<Record<string, string | undefined>> = process.env
): string | undefined {
  const value = env[ORCA_AGENT_SESSION_ID_ENV]?.trim()
  return value ? value : undefined
}

/** Match the resolved host mailbox address: workers retain their minted handle; other sessions use orca_session_id:<id>. The CLI cannot call the host resolver. */
export function injectedSessionAddress(
  env: Readonly<Record<string, string | undefined>> = process.env
): string | undefined {
  const sessionId = readInjectedAgentSessionId(env)
  if (!sessionId) {
    return undefined
  }
  const ownHandle = env.ORCA_TERMINAL_HANDLE
  return isStructuredWorkerHandle(ownHandle)
    ? ownHandle
    : `${ORCA_SESSION_ADDRESS_PREFIX}${sessionId}`
}
