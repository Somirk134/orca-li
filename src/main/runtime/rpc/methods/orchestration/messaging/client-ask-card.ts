import { writeInChat } from '../../../../../native-chat/chat-status-line'
import { parseOrcaSessionAddress } from '../../../../../../shared/agent-session/identity/orca-session-address'
import {
  clientAskCardBody,
  type ClientAskCard,
  type ClientAskCardReading
} from '../../../../../../shared/orchestration/mailbox/client-ask-card'
import type { OrchestrationDb } from '../../../../orchestration/db/orchestration-db'
import { OrchestrationError } from '../../../../orchestration/orchestration-error'

/** Writes the card once the send settles: a chat's question or handoff only, never a terminal's. */
export function clientAskCard(args: {
  asker: string
  to: string
  type: string | undefined
  subject: string
  client: { installationId: string; computer: string }
}): {
  write: (fields: Pick<ClientAskCard, 'messageId' | 'refusal'>) => void
  refused: (error: unknown) => void
} {
  const sessionId = parseOrcaSessionAddress(args.asker)
  const name = args.to.startsWith('bot:') ? args.to.slice(4).trim() : args.to.trim()
  const write = (fields: Pick<ClientAskCard, 'messageId' | 'refusal'>): void => {
    if (!sessionId || !name || (args.type !== 'question' && args.type !== 'handoff')) {
      return
    }
    const card: ClientAskCard = {
      toBotId: name.slice(0, 200),
      toBotName: name.slice(0, 200),
      purpose: args.type,
      subject: args.subject.slice(0, 300),
      client: {
        installationId: args.client.installationId,
        computer: args.client.computer.slice(0, 200)
      },
      ...fields
    }
    writeInChat(sessionId, clientAskCardBody(card), 'bot-request')
  }
  return {
    write,
    refused: (error) => {
      if (error instanceof OrchestrationError) {
        write({ refusal: error.code })
      }
    }
  }
}

/** How an ask to a paired computer's agent stands here: declined on that computer's notice, answered
 *  by its agent's answer, or not answered when its question settled without one (an unpair or
 *  re-pair notice, shown as the answer is). A handoff, which awaits no answer, takes its first reply. */
export function readClientAskOutcome(db: OrchestrationDb, messageId: string): ClientAskCardReading {
  const replies = db.db
    .prepare('SELECT id, body, payload FROM messages WHERE thread_id = ? ORDER BY rowid')
    .all(messageId)
    .map((row) => ({
      id: String(row.id),
      body: String(row.body),
      payload: typeof row.payload === 'string' ? row.payload : null
    }))
  const question = db.db
    .prepare('SELECT awaiting, conversation_id FROM peer_questions_out WHERE message_id = ?')
    .get(messageId)
  const mailIds = replies.map((reply) => reply.id)
  const reading = (outcome: ClientAskCardReading['outcome'], answer?: string) => ({
    outcome,
    answer: answer ?? null,
    mailIds,
    chatId: null
  })
  if (replies.some((reply) => reply.id === `${messageId}_declined`)) {
    return reading('dropped')
  }
  const answer = question
    ? replies.find(
        (reply) =>
          isClientAnswer(reply.payload, messageId) ||
          (!isClientNotice(reply.payload) &&
            db.getPeerMailMessage(reply.id)?.conversation_id === question.conversation_id)
      )
    : replies[0]
  if (answer) {
    return reading('answered', answer.body)
  }
  return question && question.awaiting === null
    ? reading('dropped', replies.at(-1)?.body)
    : reading(null)
}

function isClientAnswer(payload: string | null, requestId: string): boolean {
  if (!payload) {
    return false
  }
  try {
    const parsed: unknown = JSON.parse(payload)
    return (
      typeof parsed === 'object' &&
      parsed !== null &&
      'requestId' in parsed &&
      parsed.requestId === requestId &&
      'botAnswer' in parsed
    )
  } catch {
    return false
  }
}

function isClientNotice(payload: string | null): boolean {
  if (!payload) {
    return false
  }
  try {
    const parsed: unknown = JSON.parse(payload)
    return typeof parsed === 'object' && parsed !== null && 'notice' in parsed
  } catch {
    return false
  }
}
