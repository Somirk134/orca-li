import type { Options as ClaudeAgentSdkOptions } from '@anthropic-ai/claude-agent-sdk'
import { claudeLaunchServers } from '../../../mcp-servers/mcp-server-claude'
import {
  mcpServersOffInstruction,
  type McpLaunchTools
} from '../../../mcp-servers/mcp-launch-tools'

import {
  linkedSkillsSection,
  type LinkedSkillProject
} from '../../../native-chat/native-chat-skill-roots'

/** What a chat adds over the base launch: its instructions, a read-only session's limits, and a
 *  bot's own tools on top of the owner's (a read-only session gets none, nor one whose managed
 *  settings refused them). */
export async function claudeSessionOptions(
  basis: {
    instructions(linkedSkills?: string | null): Promise<string | null>
  },
  linked: readonly LinkedSkillProject[],
  tools: McpLaunchTools,
  refused: { mcpConfig: boolean }
): Promise<Pick<ClaudeAgentSdkOptions, 'systemPrompt' | 'mcpServers' | 'mcpServersDelivery'>> {
  // Claude loads every linked project's skills, so the section lists none as unloaded.
  const own = await basis.instructions(linkedSkillsSection(linked, []))
  // Managed settings that refuse --mcp-config would stop Claude starting; it starts without them.
  const toolsOff = tools.servers.length > 0 && refused.mcpConfig
  const instructions = toolsOff
    ? [
        own,
        mcpServersOffInstruction("your organization's Claude Code managed settings refuse them")
      ]
        .filter(Boolean)
        .join('\n\n')
    : own
  return {
    ...(instructions
      ? { systemPrompt: { type: 'preset', preset: 'claude_code', append: instructions } }
      : {}),
    // The user's own CLI may predate reading MCP servers from initialize, the SDK's planned default.
    ...(tools.servers.length > 0 && !toolsOff
      ? { mcpServers: claudeLaunchServers(tools), mcpServersDelivery: 'argv' as const }
      : {})
  }
}
