import type { OrchestrationDb } from '../../../../orchestration/db/orchestration-db'
import type { MessageRow } from '../../../../orchestration/db/orchestration-records'
import type { WorkerLineage } from '../../../../orchestration/db/dispatch-context/worker-follow-up-lineage'
import { completionReportFollowUp } from '../../../../orchestration/workers/reports/report-follow-up-action'
import type { ReportFollowUpAction } from '../../../../../../shared/orchestration/mailbox/orchestration-report-follow-up'
import type { OrchestrationPartyIdentity } from '../../../../../../shared/orchestration/mailbox/orchestration-party-identity'
import type { OrchestrationSessionCaller } from '../../../../orchestration/addressing/orchestration-caller-identity'
import type { OrcaRuntimeService } from '../../../../orca-runtime'
import type { StructuredMailFollowUp } from '../../../../orchestration/mailbox/structured-pointer/structured-mailbox-pointer-host-contract'
import { resolveReplyRecipient } from './recipient-routing'
import type { TerminalAgentRecipient } from './session-recipient'

export function replyFollowUp(
  _runtime: OrcaRuntimeService,
  db: OrchestrationDb,
  message: MessageRow,
  _reader: { party: OrchestrationPartyIdentity; sessionId: string } | undefined,
  lineageCache?: Map<string, WorkerLineage>
): ReportFollowUpAction | undefined {
  const report = completionReportFollowUp(db, message, lineageCache)
  if (report || db.getQuestion(message.id)) {
    return report
  }
  return db.getBotRequest(message.id)?.purpose === 'status' ? { kind: 'information' } : undefined
}

export function chatReplyFollowUp(runtime: OrcaRuntimeService): StructuredMailFollowUp {
  return (db, message) => replyFollowUp(runtime, db, message, undefined)
}

export function resolveCheckedReplyRecipient(
  runtime: OrcaRuntimeService,
  db: OrchestrationDb,
  original: MessageRow,
  replying: {
    from: string | undefined
    caller: OrchestrationSessionCaller | undefined
    terminalRecipient: TerminalAgentRecipient
  }
): ReturnType<typeof resolveReplyRecipient> {
  return resolveReplyRecipient({
    runtime,
    db,
    originalFrom: original.from_handle,
    originalRunId: original.run_id,
    terminalRecipient: replying.terminalRecipient
  })
}
