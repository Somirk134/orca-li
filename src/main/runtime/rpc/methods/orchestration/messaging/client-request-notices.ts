import type { OrcaRuntimeService } from '../../../../orca-runtime'
import type { QuestionNoticeWriter } from '../../../../orchestration/mailbox/questions/question-reconcile'
import {
  peerMailSender,
  peerMailSenderLabel,
  queuePeerMailReply
} from '../../../../orchestration/federation/peer-mail/peer-mail-delivery'
import { notifyPeerMailQueued } from '../../../../orchestration/federation/peer-mail/peer-mail-waiters'
import { generateId } from '../../../../orchestration/db/generated-id'

/** Settles retained paired requests without restarting the agent that took them. */
export function clientRequestNotices(
  runtime: OrcaRuntimeService,
  taker: string
): QuestionNoticeWriter {
  const db = runtime.getOrchestrationDb()
  const dropped = taker.startsWith('dropped:')
  return ({ messageId }) => {
    const request = db.getMessageById(messageId)
    const route = db.getPeerMailMessage(messageId)
    const conversation = route ? db.getPeerMailConversation(route.conversation_id) : undefined
    if (!request || conversation?.role !== 'peer') {
      db.recordBotRequestOutcome(messageId, 'dropped')
      return 'told'
    }
    if (db.recordBotRequestOutcome(messageId, dropped ? 'dropped' : 'unanswered')) {
      queuePeerMailReply(db, conversation.conversation_id, generateId('msg'), {
        senderLabel: peerMailSenderLabel(runtime, request.to_handle),
        fromAddress: request.to_handle,
        subject: `Re: ${request.subject}`,
        body: dropped
          ? 'The question was removed before it was answered. Decide without it, or ask again.'
          : 'The agent stopped without answering your question and has no worker running for it. Decide without it, or ask again.',
        threadId: request.thread_id ?? request.id,
        sender: peerMailSender(runtime, request.to_handle),
        notice: { requestId: request.id }
      })
      queueMicrotask(() => notifyPeerMailQueued(db.db))
    }
    return 'told'
  }
}
