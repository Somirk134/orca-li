import { z } from 'zod'
import { writeFileAtomicallyIfUnchanged } from '../filesystem/atomic-file-publication'

export const RetiredAppPluginMcpServersSchema = z.array(z.record(z.string(), z.unknown()))

type McpServersFile = {
  servers: Record<string, unknown>[]
  retiredAppPluginServers?: Record<string, unknown>[]
}

export const isAppPluginMcpServer = (server: unknown): boolean =>
  server !== null && typeof server === 'object' && Object.hasOwn(server, 'plugin')

export function retireAppPluginMcpServers(
  path: string,
  text: string | null,
  file: McpServersFile
): boolean {
  const retired = file.servers.filter(isAppPluginMcpServer)
  if (retired.length === 0) {
    return false
  }
  const stored = {
    ...file,
    servers: file.servers.filter((server) => !isAppPluginMcpServer(server)),
    retiredAppPluginServers: [...(file.retiredAppPluginServers ?? []), ...retired]
  }
  if (
    !writeFileAtomicallyIfUnchanged(path, text, `${JSON.stringify(stored, null, 2)}\n`, {
      mode: 0o600,
      credential: true
    })
  ) {
    throw new Error('MCP servers changed while retiring app-plugin servers. Try again.')
  }
  return true
}

export const retiredAppPluginMcpCredentialIds = (file: McpServersFile): string[] =>
  (file.retiredAppPluginServers ?? []).flatMap((server) =>
    typeof server.credential === 'string' ? [server.credential] : []
  )
