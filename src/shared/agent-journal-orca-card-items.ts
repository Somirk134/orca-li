import type {
  AgentJournalAgentHandoffItem,
  AgentJournalAgentStartItem as PublicAgentStartItem
} from './agent-session/journal/agent-journal-creation-facts'
import type { AgentType } from './agent-status/contracts/agent-status-types'
import type { AutomationFacts } from './automations/history/automation-history-facts'

export type { AgentJournalAgentHandoffItem }

export type AgentJournalAgentStartItem = PublicAgentStartItem & { agent?: AgentType }

export type AgentJournalAutomationSavedItem = {
  kind: 'automation-saved'
  change: 'created' | 'updated'
  automation: AutomationFacts
}

// Historical cards keep their fixed journal kinds without retaining executable feature contracts.
type HistoricalJournalCard =
  | {
      kind: 'tool-added'
      botId: string
      tool: { name: string; detail: string; remote: boolean }
      addedAt: number
    }
  | {
      kind: 'wait-ended'
      automation: { id: string; name: string }
      ending: { kind: string; at: number }
    }
  | {
      kind: 'automation-run-not-started'
      run: { runId: string; automation: { id: string; name: string } }
      error: string
      refusal?: unknown
      text: string
      at: number
    }
  | {
      kind: 'bot-item-note'
      noteId: string
      by: string | { kind: 'chat'; chatId: string; title: string | null; home?: true }
      entries: { uid: string; number: number; title: string; status: string; event: string }[]
    }

export type AgentJournalOrcaCardItem =
  | AgentJournalAgentStartItem
  | AgentJournalAgentHandoffItem
  | AgentJournalAutomationSavedItem
  | HistoricalJournalCard
