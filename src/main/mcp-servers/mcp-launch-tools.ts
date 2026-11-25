// Saved MCP headers stay behind the local relay and never reach CLI arguments or configuration.
import { McpServerFailureError } from '../../shared/mcp-servers/mcp-server-failure'
import type {
  McpServerProblem,
  McpServerDefinition
} from '../../shared/mcp-servers/mcp-server-definition'
import type { McpServersCli } from './mcp-server-host'
import { mcpServerRelay, type McpServerRelay } from './relay/mcp-server-relay'
import { MCP_SERVER_TOKEN_ENV } from '../../shared/agent-session/lifecycle/launch/agent-session-caller-env'
const LOOPBACK_HOSTS = ['127.0.0.1', 'localhost', '::1']

/** MCP servers prepared for a CLI without exposing saved credentials. */
export class McpLaunchTools {
  static readonly none = new McpLaunchTools([], {}, {}, false)
  // A private member makes the type nominal: a plain object with the same fields isn't one.
  declare private readonly nominal: true

  private constructor(
    readonly servers: readonly McpServerDefinition[],
    /** Added to the CLI's environment. */
    readonly env: Readonly<Record<string, string>>,
    /** Added to commands the CLI runs. */
    readonly commandEnv: Readonly<Record<string, string>>,
    /** A relayed server requires direct loopback access. */
    readonly relayed: boolean
  ) {}

  static async for(
    relay: Pick<McpServerRelay, 'grant'>,
    owner: { ownerId: string; folder: string; agent: string },
    servers: readonly McpServerDefinition[]
  ): Promise<McpLaunchTools> {
    if (servers.some((server) => 'url' in server && Object.keys(server.headers ?? {}).length > 0)) {
      // Header values live in the credential store; one here was never migrated, so it never launches.
      throw new McpServerFailureError('toolValuesUnmoved')
    }
    const { origin, token } = await relay.grant(owner.ownerId, owner.folder)
    const tokenEnv = { [MCP_SERVER_TOKEN_ENV]: token }
    // Claude and Pi expand `${VAR}` in a server's headers, so their config names only the variable.
    const authorization = ENV_REFERENCING_AGENTS.has(owner.agent)
      ? `Bearer \${${MCP_SERVER_TOKEN_ENV}}`
      : `Bearer ${token}`
    // Codex saves its own env into shell snapshots on disk, so only the commands it runs get the token.
    const commandsOnly = owner.agent === 'codex'
    return new McpLaunchTools(
      servers.map((server): McpServerDefinition => {
        if (!('url' in server) || !server.credential) {
          return server
        }
        return {
          name: server.name,
          url: `${origin}/bot-tools/${server.credential}/mcp`,
          transport: 'http',
          headers: { authorization }
        }
      }),
      commandsOnly ? {} : tokenEnv,
      commandsOnly ? tokenEnv : {},
      servers.some((server) => 'url' in server && server.credential)
    )
  }
}

const ENV_REFERENCING_AGENTS: ReadonlySet<string> = new Set(['claude', 'pi'])

/** `env` with the tools' additions, and loopback added to both NO_PROXY spellings when needed. */
export function withMcpLaunchToolsEnv(
  env: Record<string, string>,
  tools: McpLaunchTools
): Record<string, string> {
  if (!tools.relayed) {
    return Object.keys(tools.env).length > 0 ? { ...env, ...tools.env } : env
  }
  // Both CLIs send loopback calls into HTTP(S)_PROXY unless NO_PROXY names loopback.
  const existing = [env.NO_PROXY, env.no_proxy]
    .flatMap((value) => (value ?? '').split(','))
    .map((entry) => entry.trim())
    .filter(Boolean)
  const noProxy = [...new Set([...existing, ...LOOPBACK_HOSTS])].join(',')
  return { ...env, ...tools.env, NO_PROXY: noProxy, no_proxy: noProxy }
}

/** The servers and credential relay environment for one CLI turn. */
export async function cliWithLaunchTools(
  cli: McpServersCli,
  servers: readonly McpServerDefinition[]
): Promise<{ cli: McpServersCli; tools: McpLaunchTools }> {
  const tools = await McpLaunchTools.for(
    mcpServerRelay,
    { ownerId: cli.ownerId, folder: cli.folder, agent: cli.agent },
    servers
  )
  return { cli: { ...cli, env: withMcpLaunchToolsEnv(cli.env, tools) }, tools }
}

/** A relayed tool's server that refused its saved values says so on the row. */
export function withRelayProblems(
  cli: McpServersCli,
  servers: readonly McpServerDefinition[],
  problems: Record<string, McpServerProblem>
): Record<string, McpServerProblem> {
  const out = { ...problems }
  for (const server of servers) {
    const detail =
      'url' in server && server.credential
        ? mcpServerRelay.lastProblem(cli.folder, server.credential)
        : null
    if (detail && out[server.name]) {
      out[server.name] = { kind: 'failed', detail }
    }
  }
  return out
}

/** Explain unavailable MCP servers to the session before it tries to use them. */
export function mcpServersOffInstruction(why: string): string {
  return `Your own tools (MCP servers) are off in this session: ${why}. Don't say you have them or try to use them.`
}
