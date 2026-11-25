import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { z } from 'zod'
import { BotToolServerSchema, type BotToolServer } from '../../shared/bot-tools'
import {
  RetiredAppPluginMcpServersSchema,
  isAppPluginMcpServer,
  retireAppPluginMcpServers
} from '../mcp-servers/retired-app-plugin-mcp-servers'
import { botToolCredentialsFingerprint } from './bot-tool-credentials'
import { botToolsPath } from './bot-tools-path'
import { advanceBotToolsEpoch } from './bot-tools-revision'

const BotToolsFile = z.looseObject({
  servers: z.array(z.record(z.string(), z.unknown())),
  retiredAppPluginServers: RetiredAppPluginMcpServersSchema.optional()
})

export type BotToolsSnapshot = {
  text: string | null
  file: z.infer<typeof BotToolsFile>
  servers: BotToolServer[]
  version: string
}

function parseFile(text: string | null) {
  if (text === null) {
    return BotToolsFile.safeParse({ servers: [] })
  }
  try {
    return BotToolsFile.safeParse(JSON.parse(text))
  } catch {
    return BotToolsFile.safeParse(null)
  }
}

export async function readRawSnapshot(folder: string): Promise<BotToolsSnapshot> {
  let text: string | null
  try {
    text = await readFile(botToolsPath(folder), 'utf8')
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
      throw error
    }
    text = null
  }
  let parsed = parseFile(text)
  if (parsed.success && retireAppPluginMcpServers(botToolsPath(folder), text, parsed.data)) {
    advanceBotToolsEpoch(folder)
    text = await readFile(botToolsPath(folder), 'utf8')
    parsed = parseFile(text)
  }
  if (
    !parsed.success ||
    parsed.data.servers.some(isAppPluginMcpServer) ||
    parsed.data.servers.some((server) => !BotToolServerSchema.safeParse(server).success) ||
    new Set(parsed.data.servers.map((server) => server.name)).size !== parsed.data.servers.length
  ) {
    throw new Error('The bot tools file is invalid. Repair it before editing tools.')
  }
  const servers = parsed.data.servers.map((server) => BotToolServerSchema.parse(server))
  return {
    text,
    file: parsed.data,
    servers,
    // A header-only edit keeps the file and its credential id, so the saved values count too.
    version: createHash('sha256')
      .update(text ?? '')
      .update(botToolCredentialsFingerprint(folder, credentialsOf(servers)))
      .digest('hex')
  }
}

export const credentialsOf = (servers: readonly BotToolServer[]): Set<string> =>
  new Set(
    servers.flatMap((server) => ('url' in server && server.credential ? [server.credential] : []))
  )
