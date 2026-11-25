import type { OrchestrationDb } from '../../../../orchestration/db/orchestration-db'
import type { MessageRow } from '../../../../orchestration/db/orchestration-records'
import { OrchestrationError } from '../../../../orchestration/orchestration-error'

/** Retains the answer field older paired computers read from request replies. */
export function clientRequestAnswer(
  db: OrchestrationDb,
  original: MessageRow
): { botAnswer?: { requestId: string; view: Record<string, string> } } {
  const request = db.getBotRequest(original.id)
  if (!request) {
    return {}
  }
  if (request.purpose === 'status') {
    throw new OrchestrationError(
      'invalid_argument',
      'That message is informational and needs no reply.'
    )
  }
  if (!db.recordBotAnswer(original.id)) {
    throw new OrchestrationError(
      'already_answered',
      'You already answered that request. Send new mail to continue.'
    )
  }
  return { botAnswer: { requestId: original.id, view: {} } }
}
