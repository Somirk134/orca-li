import { McpServerFailureError } from '../../shared/mcp-servers/mcp-server-failure'
import {
  McpServerInputSchema,
  mcpServerInputError,
  type McpServerDetails,
  type McpServerInput,
  type McpServerSecretInput,
  type McpServerDefinition
} from '../../shared/mcp-servers/mcp-server-definition'
import { readMcpServersSnapshot } from './mcp-server-file'
import { mcpServerCredentialHeaderNames } from './mcp-server-credentials'

export async function readMcpServerDetails(
  folder: string,
  name: string
): Promise<McpServerDetails> {
  const { servers, version } = await readMcpServersSnapshot(folder)
  const server = servers.find((entry) => entry.name === name)
  if (!server) {
    throw new McpServerFailureError('toolGone')
  }
  return mcpServerDetailsOf(folder, server, version)
}

/** `server` for the editor, its saved values masked; `folder` holds its credential. */
export function mcpServerDetailsOf(
  folder: string,
  server: McpServerDefinition,
  version: string
): McpServerDetails {
  const masked = (values: Record<string, string> | undefined) =>
    Object.keys(values ?? {}).map((key) => ({ key, configured: true }))
  return {
    version,
    server:
      'url' in server
        ? {
            name: server.name,
            url: server.url,
            transport: 'http',
            headers: server.credential
              ? mcpServerCredentialHeaderNames(folder, server.credential).map((key) => ({
                  key,
                  configured: true
                }))
              : masked(server.headers)
          }
        : { name: server.name, command: server.command, args: server.args, env: masked(server.env) }
  }
}

export function resolveMcpServerInput(
  input: McpServerInput,
  previous?: McpServerDefinition,
  platform: NodeJS.Platform = process.platform
): McpServerDefinition {
  const result = McpServerInputSchema.safeParse(input)
  if (!result.success) {
    throw new McpServerFailureError('toolDetailsInvalid')
  }
  const draft = result.data
  const remote = 'url' in draft
  const destinationUnchanged =
    previous &&
    (remote
      ? 'url' in previous && new URL(previous.url).origin === new URL(draft.url).origin
      : 'command' in previous && previous.command === draft.command)
  const saved =
    previous &&
    (remote
      ? 'url' in previous
        ? previous.headers
        : undefined
      : 'command' in previous
        ? previous.env
        : undefined)
  const rows = remote ? draft.headers : draft.env
  const validationError = mcpServerInputError(draft, platform)
  if (validationError) {
    throw new Error(validationError)
  }
  const entries = rows.map((row: McpServerSecretInput): [string, string] => {
    let value = row.value
    if (row.keep) {
      if (!destinationUnchanged) {
        throw new McpServerFailureError('toolDestinationChanged')
      }
      value = saved?.[row.key]
      if (value === undefined) {
        throw new McpServerFailureError('toolSavedValueGone')
      }
    }
    if (value === undefined || (!row.keep && value === '') || (remote && /[\r\n]/.test(value))) {
      throw new McpServerFailureError('toolValueMissing')
    }
    return [row.key, value]
  })
  const secrets = Object.fromEntries(entries)
  // The editor never sees a sign-in: with no headers it stays, and a new address starts a new one.
  const signIn =
    previous && 'url' in previous && entries.length === 0 ? previous.credential : undefined
  return remote
    ? {
        name: draft.name,
        url: draft.url,
        transport: 'http',
        headers: secrets,
        ...(signIn ? { credential: signIn } : {})
      }
    : { name: draft.name, command: draft.command, args: draft.args, env: secrets }
}
