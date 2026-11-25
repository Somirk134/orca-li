import { readAnswerSenderSnapshot } from '../../../../../shared/agent-session/journal/answer-sender-snapshot'
/** Snapshot distinct sender provenance and join mail to its surviving Run, Dispatch and message records. */

import type {
  AgentMessageSource,
  AgentMessageSender,
  OrchestrationMailNotice
} from '../../../../../shared/agent-session/journal/agent-session-message-source'
import type { AgentJournalMessageItem } from '../../../../../shared/agent-session/journal/agent-session-journal-types'
import type { MessageRow } from '../../db/orchestration-records'
import type { OrchestrationDb } from '../../db/orchestration-db'
import {
  agentMessageLineage,
  reportsToConversation,
  type Lineage
} from '../senders/agent-message-relation'
import { agentMessageSender, type SenderSnapshotResolver } from '../senders/agent-message-sender'
import { readMessageSenderDispatch } from '../../db/messages/message-sender-dispatch'
import type { WorkerIdentity } from '../../workers/identity/worker-identity'
import type { OrchestrationCliCommand } from '../../workers/launch/orchestration-cli-command'
import type { ReportFollowUpAction } from '../../../../../shared/orchestration/mailbox/orchestration-report-follow-up'
import {
  formatMessageBannerWithContent,
  formatMessagePointer
} from '../formatting/message-formatting'
import { structuredAgentSessionBlocksTooLarge } from '../../../../../shared/rpc-contract/structured-agent-session/structured-agent-session-message-params'

export type MailSourceMessage = Pick<
  MessageRow,
  'id' | 'from_handle' | 'run_id' | 'type' | 'payload' | 'answer_sender_snapshot' | 'created_at'
> & { thread_id?: string | null }

export function structuredMailSource(input: {
  db: OrchestrationDb | null
  mailboxHandle: string
  dispatchId: string | null
  batch: readonly MailSourceMessage[]
  senderSnapshot: SenderSnapshotResolver
  /** The chat reading it, so an answer to a thread ask it passed on goes back to that thread. */
  sessionId?: string
}): AgentMessageSource & { orchestration: OrchestrationMailNotice } {
  const groups = new Map<
    string,
    { message: MailSourceMessage; report: ReportFact; recorded: WorkerIdentity | null }[]
  >()
  for (const message of input.batch) {
    // A reused terminal can send for several Dispatches; each is its own sender.
    const recorded = recordedWorker(input.db, message)
    const key = JSON.stringify([
      message.from_handle,
      message.answer_sender_snapshot ?? null,
      recorded?.dispatchId ?? null
    ])
    let group = groups.get(key)
    if (!group) {
      group = []
      groups.set(key, group)
    }
    group.push({ message, report: reportFact(message), recorded })
  }
  const senders: AgentMessageSender[] = []
  for (const group of groups.values()) {
    const address = group[0]!.message.from_handle
    const saved = readAnswerSenderSnapshot(group[0]!.message.answer_sender_snapshot)
    const accepted = saved?.party.address === address ? saved : undefined
    const reported = group.find(({ report }) => report.kind === 'valid')?.report
    // Orca's record of the sending Dispatch proves lineage whatever that Dispatch's state at delivery.
    const recordedDispatchId = group[0]!.recorded?.dispatchId
    const guardedAnswer = accepted
      ? undefined
      : historicalAnswerSender(group[0]!.message, input.db, input.senderSnapshot)
    const sender =
      accepted ??
      guardedAnswer ??
      agentMessageSender(
        address,
        input.db,
        input.senderSnapshot,
        recordedDispatchId ?? (reported?.kind === 'valid' ? reported.dispatchId : undefined),
        // The oldest message decides, so mail sent before a rebind never takes the new coordinator.
        group.map(({ message }) => message.created_at).toSorted()[0],
        group[0]!.recorded
      )
    const relations = new Map<string, Lineage | undefined>()
    const values = group.map(({ message, report }) => {
      // Sender and DB are fixed by this group/invocation; every varying evidence field is keyed.
      const key = JSON.stringify([
        input.mailboxHandle,
        input.dispatchId,
        message.run_id,
        message.type,
        report
      ])
      if (!relations.has(key)) {
        relations.set(
          key,
          report.kind === 'invalid'
            ? undefined
            : agentMessageLineage({
                db: input.db,
                sender: sender.party,
                recipient: input.mailboxHandle,
                runId: message.run_id,
                reportedDispatchId:
                  recordedDispatchId ?? (report.kind === 'valid' ? report.dispatchId : undefined),
                recipientDispatchId: input.dispatchId,
                messageType: message.type
              })
        )
      }
      return relations.get(key)
    })
    const relation = values[0]?.relation
    const agreed = values.every((value) => value?.relation === relation)
    const workerReports =
      !accepted && agreed && values.every((value) => value && reportsToConversation(value))
    senders.push({
      ...sender,
      ...((accepted?.relation ?? relation) && agreed
        ? { relation: accepted?.relation ?? relation }
        : {}),
      ...(workerReports ? { toConversation: true as const } : {})
    })
  }
  return {
    kind: 'agent',
    senders,
    orchestration: {
      message: 'mail-notice',
      mailbox: input.mailboxHandle,
      dispatchId: input.dispatchId,
      messages: input.batch.map((message) => ({
        messageId: message.id,
        runId: message.run_id,
        from: message.from_handle
      }))
    }
  }
}

/** One orchestration message as one chat message: the whole message, with who it is from.
 *  `whole` is false when it would exceed a chat message's limit; that one then points at `check`
 *  and stays unread there. */
export function structuredMailMessage(input: {
  db: OrchestrationDb
  mailboxHandle: string
  dispatchId: string | null
  message: MessageRow
  cliCommand: OrchestrationCliCommand
  senderSnapshot: SenderSnapshotResolver
  followUp: ReportFollowUpAction | undefined
  /** The chat reading it. */
  sessionId?: string
}): { body: AgentJournalMessageItem; whole: boolean } {
  const from = structuredMailSource({ ...input, batch: [input.message] })
  const formatting = {
    cliCommand: input.cliCommand,
    followUp: input.followUp,
    peerMail: input.db
  }
  const formatted = formatMessageBannerWithContent(input.message, formatting)
  const whole = [{ type: 'text' as const, text: formatted.text }]
  if (!structuredAgentSessionBlocksTooLarge(whole)) {
    return {
      body: {
        kind: 'message',
        role: 'user',
        blocks: whole,
        from: {
          ...from,
          orchestration: {
            ...from.orchestration,
            messages: from.orchestration.messages.map((message) => ({
              ...message,
              content: formatted.content
            }))
          }
        }
      },
      whole: true
    }
  }
  const pointer = formatMessagePointer(
    1,
    input.mailboxHandle,
    input.cliCommand,
    undefined,
    undefined,
    [input.message.id]
  ).trim()
  return {
    body: { kind: 'message', role: 'user', blocks: [{ type: 'text', text: pointer }], from },
    whole: false
  }
}

/** The worker this mail was recorded from when it was written. */
function recordedWorker(
  db: OrchestrationDb | null,
  message: MailSourceMessage
): WorkerIdentity | null {
  try {
    return db ? readMessageSenderDispatch(db, message.id) : null
  } catch {
    // Failure to resolve a label must not block delivery.
    return null
  }
}

type ReportFact = { kind: 'mail' } | { kind: 'invalid' } | { kind: 'valid'; dispatchId: string }

function reportFact(message: MailSourceMessage): ReportFact {
  if (message.type !== 'worker_done') {
    return { kind: 'mail' }
  }
  if (message.payload) {
    try {
      const payload: unknown = JSON.parse(message.payload)
      if (
        typeof payload === 'object' &&
        payload !== null &&
        'dispatchId' in payload &&
        typeof payload.dispatchId === 'string' &&
        payload.dispatchId.length > 0
      ) {
        return { kind: 'valid', dispatchId: payload.dispatchId }
      }
    } catch {
      // Invalid evidence stays unknown; delivery and the other messages remain intact.
    }
  }
  return { kind: 'invalid' }
}

/** Old answers may use today's binding only while the exact accepted answer generation still owns it. */
function historicalAnswerSender(
  message: MailSourceMessage,
  db: OrchestrationDb | null,
  snapshot: SenderSnapshotResolver
): AgentMessageSender | undefined {
  if (!db || !message.from_handle.startsWith('run:') || !message.thread_id) {
    return
  }
  const question = db.getQuestion(message.thread_id)
  const run = db.getRun(message.from_handle.slice(4))
  if (
    !question ||
    question.answer_message_id !== message.id ||
    question.run_id !== run?.id ||
    question.answered_by_generation === null ||
    question.answered_by_generation !== run.consumer_generation
  ) {
    return
  }
  return agentMessageSender(message.from_handle, db, snapshot)
}
