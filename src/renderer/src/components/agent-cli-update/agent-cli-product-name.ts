import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { AgentCliUpdateAgent } from '../../../../shared/agent-launch/installation/agent-cli-update'

export function agentCliProductName(
  agent: AgentCliUpdateAgent,
  t: Translate = translate,
  _length: 'full' | 'short' = 'full'
): string {
  switch (agent) {
    case 'claude':
      return t('agentCliUpdate.claudeProduct', 'Claude Code')
    case 'codex':
      return t('agentCliUpdate.codexProduct', 'Codex CLI')
    case 'opencode':
      return t('agentCliUpdate.opencodeProduct', 'OpenCode')
    case 'cursor':
      return t('agentCliUpdate.cursorProduct', 'Cursor CLI')
  }
}
