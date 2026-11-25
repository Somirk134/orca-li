// A Pi agent's MCP servers reach its session through an extension Orca loads with it, which registers
// them for that session only (Pi 0.99+); nothing is written to the owner's mcp.json or the folder's.
import type { McpLaunchTools } from './mcp-launch-tools'

export const PI_MCP_SERVERS_ENV = 'ORCA_PI_MCP_SERVERS'
export const PI_MCP_SERVERS_EXTENSION_FILE = 'orca-bot-tools.ts'

// The variable is dropped once read so the commands Pi runs don't inherit it, and kept for the process
// so a reload, which reruns this in a fresh runtime, registers them again; a server Pi refuses is
// skipped, since an extension that throws stops Pi.
export const PI_MCP_SERVERS_EXTENSION_SOURCE = [
  `const KEPT = Symbol.for('orca.${PI_MCP_SERVERS_ENV}')`,
  'export default function (pi) {',
  `  globalThis[KEPT] ??= process.env.${PI_MCP_SERVERS_ENV}`,
  `  delete process.env.${PI_MCP_SERVERS_ENV}`,
  '  const raw = globalThis[KEPT]',
  "  if (!raw || typeof pi.registerMcpServer !== 'function') return",
  '  for (const [name, config] of Object.entries(JSON.parse(raw))) {',
  '    try {',
  '      pi.registerMcpServer(name, config)',
  '    } catch (error) {',
  '      console.error(`Orca could not add the tool ${name}:`, error)',
  '    }',
  '  }',
  '}',
  ''
].join('\n')

/** The servers as Pi's `mcp.json` entries, by name; null when there are none. */
export function piMcpServersConfig(tools: McpLaunchTools): string | null {
  if (tools.servers.length === 0) {
    return null
  }
  return JSON.stringify(
    Object.fromEntries(
      tools.servers.map((server) => [
        server.name,
        'url' in server
          ? { url: server.url, ...(server.headers ? { headers: server.headers } : {}) }
          : {
              command: server.command,
              args: server.args,
              ...(server.env ? { env: server.env } : {})
            }
      ])
    )
  )
}
