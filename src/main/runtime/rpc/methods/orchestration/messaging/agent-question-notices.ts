import type { OrcaRuntimeService } from '../../../../orca-runtime'
import type { QuestionNoticeWriter } from '../../../../orchestration/mailbox/questions/question-reconcile'
import type { ChatStateReader } from '../../../../../native-chat/agent-session-wire/observations/chat-turn-running'
import { clientRequestNotices } from './client-request-notices'
import { workerAskNotices } from './worker-ask-notices'
import { remoteAskNotices } from './remote-ask-notices'

export async function agentQuestionNotices(
  runtime: OrcaRuntimeService,
  taker: string,
  _messageIds: readonly string[],
  _readChat?: ChatStateReader
): Promise<QuestionNoticeWriter> {
  const client = clientRequestNotices(runtime, taker)
  const worker = workerAskNotices(runtime, taker)
  const remote = remoteAskNotices(runtime, taker)
  return (notice) => {
    switch (notice.kind) {
      case 'client-request':
        return client(notice)
      case 'remote-ask':
        return remote(notice)
      case 'worker-ask':
        return worker(notice)
    }
  }
}
