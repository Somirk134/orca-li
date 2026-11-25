import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { z } from 'zod'
import {
  McpServerDefinitionSchema,
  type McpServerDefinition
} from '../../shared/mcp-servers/mcp-server-definition'
import {
  RetiredAppPluginMcpServersSchema,
  isAppPluginMcpServer,
  retireAppPluginMcpServers
} from './retired-app-plugin-mcp-servers'
import { mcpServerCredentialsFingerprint } from './mcp-server-credentials'
import { mcpServersPath } from './mcp-server-path'
import { advanceMcpServersEpoch } from './mcp-server-revision'

const McpServersFile = z.looseObject({
  servers: z.array(z.record(z.string(), z.unknown())),
  retiredAppPluginServers: RetiredAppPluginMcpServersSchema.optional()
})

export type McpServersSnapshot = {
  text: string | null
  file: z.infer<typeof McpServersFile>
  servers: McpServerDefinition[]
  version: string
}

function parseFile(text: string | null) {
  if (text === null) {
    return McpServersFile.safeParse({ servers: [] })
  }
  try {
    return McpServersFile.safeParse(JSON.parse(text))
  } catch {
    return McpServersFile.safeParse(null)
  }
}

export async function readRawSnapshot(folder: string): Promise<McpServersSnapshot> {
  let text: string | null
  try {
    text = await readFile(mcpServersPath(folder), 'utf8')
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
      throw error
    }
    text = null
  }
  let parsed = parseFile(text)
  if (parsed.success && retireAppPluginMcpServers(mcpServersPath(folder), text, parsed.data)) {
    advanceMcpServersEpoch(folder)
    text = await readFile(mcpServersPath(folder), 'utf8')
    parsed = parseFile(text)
  }
  if (
    !parsed.success ||
    parsed.data.servers.some(isAppPluginMcpServer) ||
    parsed.data.servers.some((server) => !McpServerDefinitionSchema.safeParse(server).success) ||
    new Set(parsed.data.servers.map((server) => server.name)).size !== parsed.data.servers.length
  ) {
    throw new Error('The MCP servers file is invalid. Repair it before editing servers.')
  }
  const servers = parsed.data.servers.map((server) => McpServerDefinitionSchema.parse(server))
  return {
    text,
    file: parsed.data,
    servers,
    // A header-only edit keeps the file and its credential id, so the saved values count too.
    version: createHash('sha256')
      .update(text ?? '')
      .update(mcpServerCredentialsFingerprint(folder, credentialsOf(servers)))
      .digest('hex')
  }
}

export const credentialsOf = (servers: readonly McpServerDefinition[]): Set<string> =>
  new Set(
    servers.flatMap((server) => ('url' in server && server.credential ? [server.credential] : []))
  )
