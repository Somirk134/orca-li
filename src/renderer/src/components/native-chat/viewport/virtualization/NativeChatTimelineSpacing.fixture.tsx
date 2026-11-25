import { defineFixture } from '../../../../component-fixtures/component-fixture'
import type { NativeChatMessage } from '../../../../../../shared/native-chat/native-chat-types'
import type { AgentMessageSource } from '../../../../../../shared/agent-session/journal/agent-session-message-source'
import type { NativeChatTranscriptRowContext } from '../../messages/rows/NativeChatTranscriptRow'
import { buildNativeChatTranscriptSlots } from '../../conversation/slots/native-chat-transcript-slots'
import { NativeChatTranscriptRowStack } from './NativeChatTranscriptItems'

const start = Date.parse('2026-11-20T15:14:00Z')
let clock = start
const row = (
  id: string,
  role: NativeChatMessage['role'],
  text: string,
  extra: Partial<NativeChatMessage> = {}
): NativeChatMessage => ({
  id,
  role,
  timestamp: (clock += 30_000),
  source: 'transcript',
  blocks: text ? [{ type: 'text', text }] : [],
  ...extra
})

const workerUpdate = (id: string, name: string): NativeChatMessage =>
  row(id, 'user', 'Pushed the fix and the checks pass.', {
    from: {
      kind: 'agent',
      senders: [
        {
          party: { address: `term_${id}`, terminalHandle: `term_${id}`, orcaSessionId: null },
          name,
          agent: 'claude',
          relation: 'worker'
        }
      ],
      orchestration: {
        message: 'mail-notice',
        mailbox: 'term_agent',
        dispatchId: null,
        messages: []
      }
    } satisfies AgentMessageSource
  })

const messages: NativeChatMessage[] = [
  row('ask', 'user', 'Can you split the item comment work into its own PR?'),
  row('reply-1', 'assistant', 'On it. I asked two workers to take the pickers and the mail turn.'),
  workerUpdate('w1', 'Item comment box @ and / pickers'),
  workerUpdate('w2', 'Agent group room mail-turn @mention routing'),
  row('reply-2', 'assistant', 'Moved to a new PR and asked you about the picker item.'),
  row('reply-3', 'assistant', 'Dropped it from the PR.')
]
const turnKeys = ['ask', 'ask', 'w1', 'w2', 'ask', 'ask']

const slots = buildNativeChatTranscriptSlots({
  messages,
  turnKeys,
  liveTurnKey: undefined,
  receipts: new Map(),
  turnStatuses: {
    active: null,
    completedByTurn: { ask: { startedAt: start, thinking: false, workedSeconds: 141 } }
  },
  turnDiffs: new Map(),
  expandedTurnKeys: new Set(),
  isWorking: false,
  lifecycleWorking: false
})

const context: NativeChatTranscriptRowContext = {
  expandSignal: false,
  revealedDiff: null,
  taskListPredecessors: new Map(),
  expandedTurnIds: new Set(),
  onToggleExpandedTurn: () => {},
  onScrollMessageToTop: () => {},
  readerAtEnd: () => true,
  onRevealDiff: () => {}
}

/** A chat with ordinary prompts, replies and worker updates. */
export const activityMix = defineFixture({
  width: 720,
  render: () => (
    <div className="bg-chat-pane p-4">
      <NativeChatTranscriptRowStack slots={slots} context={context} />
    </div>
  )
})
