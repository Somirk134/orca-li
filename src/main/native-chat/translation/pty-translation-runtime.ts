import type { AgentSessionRecordStore } from '../../runtime/agent-session/records/agent-session-record-store'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'

export type TranslationRecords = Pick<AgentSessionRecordStore, 'hostId' | 'ptyTranslation'>
export type Runtime = Pick<
  OrcaRuntimeService,
  | 'resolveTerminalPane'
  | 'getStructuredAgentCliSourceRoute'
  | 'getTerminalProcessIncarnation'
  | 'getAgentStatusRowsForPane'
  | 'readPaneAgentIdentity'
  | 'sendTerminal'
> & {
  openAgentSessionRecordStore: () => Promise<TranslationRecords>
}
