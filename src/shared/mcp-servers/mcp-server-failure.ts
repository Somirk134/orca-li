import type { CopyTranslate } from '../i18n/english-translate'

export const MCP_SERVER_FAILURE_COPY = {
  toolGone: 'This server is no longer configured.',
  toolDetailsInvalid: 'Tool details are invalid. Check the name, URL or executable and values.',
  toolDestinationChanged:
    'The credential destination changed. Re-enter saved values or remove their rows.',
  toolSavedValueGone: 'That saved value is no longer available. Re-enter it or remove its row.',
  toolValueMissing: 'Enter a value for each row, or remove the row.',
  toolCredentialsUnreadable:
    'The saved server credentials are unreadable. Re-enter the tool’s values.',
  toolSignInManaged: 'Orca signs in to this tool. Sign it in or out instead.',
  toolCredentialsRaced: 'The server credentials changed in another Orca. Try again.',
  toolSourceManaged: 'Orca manages this tool. Change it where you set it up.',
  toolValuesUnmoved: 'A tool still holds its saved values. Reopen the server list to move them.',
  toolCodexCheckFailed:
    'Codex could not check or connect the tools. Check its setup and try again.',
  toolCodexNoThread: 'Codex started no thread to check the tools in.',
  toolSignInFolderFailed: "Couldn't prepare the sign-in folder: {{detail}}",
  toolClaudePrepareFailed:
    "Couldn't prepare {{name}} in Claude Code. Check its tool configuration.",
  toolNameTaken: 'This host already has a server named {{name}}.',
  toolNameTakenByAgent:
    'Your {{agent}} already has a tool named {{name}}, which this host gets too. Pick another name with --name.',
  toolNameTakenByCodexStdio:
    "Your Codex already has a local tool named {{name}}, so this host's {{name}} can't run. Rename this server.",
  toolNotUpdated: 'The tool was not updated.',
  toolSignInAddressIncomplete: 'Paste the whole address the sign-in page ended on.',
  toolSignInAddressWrong:
    "That isn't the address this sign-in ends on. Start it again with Connect, sign in, then paste the address your browser shows.",
  toolSignInEnded: 'The sign-in had already ended or timed out. Start it again with Connect.',
  toolNotFound: 'This host has no server named {{name}}.',
  toolNeedsNoSignIn: '{{name}} uses its saved values and needs no sign-in.',
  toolSignInAgentUnsupported:
    'Orca signs {{name}} in only for Claude Code and Codex. Add it with its sign-in values instead.',
  toolCodexNoSignInPage: 'Codex gave no sign-in page for {{name}}.',
  toolClaudeSignInFailed: "Claude couldn't start signing in to {{name}}.",
  toolClaudeNoSignInPage: "Claude didn't open a sign-in page for {{name}}."
} as const
export type McpServerFailureCode = keyof typeof MCP_SERVER_FAILURE_COPY

export type McpServerFailureParams = Record<string, string | number>

/** A failure by code, as main sends it next to its English. */
export type McpServerFailure = { code: McpServerFailureCode; params?: McpServerFailureParams }

const SLOT = /\{\{(\w+)\}\}/g

export function isMcpServerFailureCode(value: unknown): value is McpServerFailureCode {
  return typeof value === 'string' && Object.hasOwn(MCP_SERVER_FAILURE_COPY, value)
}

export const MCP_SERVER_FAILURE_CODES: McpServerFailureCode[] =
  Object.keys(MCP_SERVER_FAILURE_COPY).filter(isMcpServerFailureCode)

/** The English main shows and the CLI prints; one pass, so a value holding "{{x}}" stays verbatim. */
export function mcpServerFailureEnglish(failure: McpServerFailure): string {
  const params = failure.params ?? {}
  return MCP_SERVER_FAILURE_COPY[failure.code].replace(SLOT, (slot, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : slot
  )
}

export function mcpServerFailure(
  code: McpServerFailureCode,
  params?: McpServerFailureParams
): McpServerFailure {
  return params && Object.keys(params).length > 0 ? { code, params } : { code }
}

/** The English of each failure in `table`, for main code that passes failures as text. */
export function mcpServerFailureEnglishTable<K extends string>(
  table: Record<K, McpServerFailure>
): Record<K, string> {
  const english: Partial<Record<K, string>> = {}
  for (const name in table) {
    english[name] = mcpServerFailureEnglish(table[name])
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the loop filled every key of `table`.
  return english as Record<K, string>
}

/** Thrown in main; RPC sends its English as the message and its code in `data.mcpServerFailure`. */
export class McpServerFailureError extends Error {
  readonly data: { mcpServerFailure: McpServerFailure }

  constructor(code: McpServerFailureCode, params?: McpServerFailureParams) {
    const failure = mcpServerFailure(code, params)
    super(mcpServerFailureEnglish(failure))
    this.name = 'McpServerFailureError'
    this.data = { mcpServerFailure: failure }
  }
}

/** A failure from the wire, or null when its code is unknown here or a slot's value is missing. */
export function readMcpServerFailure(value: unknown): McpServerFailure | null {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const code: unknown = 'code' in value ? value.code : undefined
  const params: unknown = 'params' in value ? value.params : undefined
  if (!isMcpServerFailureCode(code)) {
    return null
  }
  const values: McpServerFailureParams = {}
  if (typeof params === 'object' && params !== null) {
    for (const [name, entry] of Object.entries(params)) {
      if (typeof entry === 'string' || (typeof entry === 'number' && Number.isFinite(entry))) {
        values[name] = entry
      }
    }
  }
  const template = MCP_SERVER_FAILURE_COPY[code]
  const filled = [...template.matchAll(SLOT)].every(([, name]) => Object.hasOwn(values, name))
  return filled ? mcpServerFailure(code, values) : null
}

/** A failure in the reader's language; English is the catalog's fallback. */
export function mcpServerFailureText(failure: McpServerFailure, t: CopyTranslate): string {
  return t(
    `mcpServers.failures.${failure.code}`,
    MCP_SERVER_FAILURE_COPY[failure.code],
    failure.params
  )
}

/** A status line main sent as English with an optional code: translated when the code is known. */
export function mcpServerCodedText(english: string, failure: unknown, t: CopyTranslate): string {
  const known = readMcpServerFailure(failure)
  return known ? mcpServerFailureText(known, t) : english
}
