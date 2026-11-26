import { translate } from '@/i18n/i18n'
import { TUI_AGENT_FAVICON_DOMAINS } from '../../../../shared/agent-launch/catalog/tui-agent-favicon-domains'
import type { AgentCatalogEntry } from './agent-catalog'

export function buildAgentCatalogEntries(): AgentCatalogEntry[] {
  const entries: AgentCatalogEntry[] = [
    {
      id: 'claude',
      label: translate('auto.lib.agent.catalog.0708ed89f1', 'Claude'),
      cmd: 'claude',
      homepageUrl: 'https://code.claude.com/docs'
    },
    {
      id: 'opencode',
      label: translate('auto.lib.agent.catalog.e7a4ca5103', 'OpenCode'),
      cmd: 'opencode',
      homepageUrl: 'https://opencode.ai/docs/cli/'
    },
    {
      id: 'codex',
      label: translate('auto.lib.agent.catalog.760bc6883d', 'Codex'),
      cmd: 'codex',
      homepageUrl: 'https://github.com/openai/codex'
    },
    {
      id: 'pi',
      label: translate('auto.lib.agent.catalog.302934c5d9', 'Pi'),
      cmd: 'pi',
      homepageUrl: 'https://pi.dev'
    },
    {
      id: 'antigravity',
      label: translate('auto.lib.agent.catalog.691dd11789', 'Antigravity'),
      cmd: 'agy',
      searchAliases: ['agy'],
      homepageUrl: 'https://antigravity.google/docs/cli-overview'
    },
    {
      id: 'cursor',
      label: translate('auto.lib.agent.catalog.667c104cff', 'Cursor'),
      cmd: 'cursor-agent',
      homepageUrl: 'https://cursor.com/cli'
    },
    {
      id: 'dsh',
      label: translate('auto.lib.agent.catalog.dsh_label', 'DeepSeek Harness'),
      cmd: 'dsh-tui',
      searchAliases: ['deepseek', 'dsh', 'dst', 'deepseek harness'],
      // Why: Orca launches the community dsh-TUI; DeepSeek's site installs only `dsh`, and the unscoped npm `dsh-tui` is a dead prototype.
      homepageUrl: 'https://github.com/ccch1mneyyy/dsh-TUI#quick-start'
    }
  ]
  return entries.map((entry) => {
    const faviconDomain = TUI_AGENT_FAVICON_DOMAINS[entry.id]
    return faviconDomain ? { ...entry, faviconDomain } : entry
  })
}
