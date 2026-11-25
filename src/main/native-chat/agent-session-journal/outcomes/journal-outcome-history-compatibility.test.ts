import { expect, it } from 'vitest'
import { AgentJournalKnownSchemas } from '../../../../shared/agent-session/journal/agent-session-journal-schemas'
import { createJournalReducerState } from '../projection/journal-reducer'
import {
  decodeJournalOutcomeItem,
  encodeJournalOutcomes,
  journalOutcomeScalars
} from './journal-outcome-codec'

it('keeps ordinary and retired historical card bodies readable through every saved outcome format', () => {
  expect(AgentJournalKnownSchemas.bodies.map((schema) => schema.shape.kind.value)).toEqual([
    'message',
    'agent-start',
    'agent-handoff',
    'tool-call',
    'diff',
    'approval',
    'question',
    'status',
    'turn',
    'automation-saved',
    'tool-added',
    'wait-ended',
    'automation-run-not-started',
    'bot-item-note'
  ])
  const automation = {
    id: 'automation-1',
    name: 'Old scheduled work',
    enabled: true,
    nextRunAt: 2,
    updatedAt: 1,
    dtstart: 1,
    rrule: 'FREQ=DAILY',
    workspaceId: null,
    bot: { botId: 'retired-bot' },
    on: [{ id: 'trigger-1', source: 'webhook', event: 'received' }],
    once: { by: 3 }
  }
  const resolution = {
    state: 'resolved',
    selectedOptionId: null,
    resolvedBy: null,
    resolvedAt: 2
  }
  const payload = { head: 'old patch', byteLength: 9, digest: 'digest', truncated: false }
  const bodies = [
    {
      kind: 'message',
      role: 'assistant',
      blocks: [
        { type: 'text', text: 'Old answer', botContext: { botId: 'retired-bot', changed: [] } }
      ],
      connectorConversation: { source: 'slack', externalId: 'old-channel' },
      carriedCards: [{ messageId: 'old-message', fingerprint: 'fingerprint' }]
    },
    { kind: 'agent-start', dispatchId: 'dispatch-1', task: 'Inspect code', agent: 'codex' },
    { kind: 'agent-handoff', launchId: 'launch-1', task: 'Continue inspection' },
    { kind: 'tool-call', name: 'shell', input: { command: 'pwd' }, state: 'completed' },
    { kind: 'diff', path: 'src/main.ts', patch: payload },
    { kind: 'approval', title: 'Allow shell', detail: null, options: [], resolution },
    { kind: 'question', question: 'Continue?', options: [], resolution },
    {
      kind: 'status',
      text: 'Old memory update',
      botMemoryUpdated: {
        botId: 'retired-bot',
        added: ['remembered'],
        removed: [],
        topics: ['project'],
        otherChanges: 0
      }
    },
    { kind: 'turn', turnId: 'turn-1', state: 'completed', completedAt: 2 },
    { kind: 'automation-saved', change: 'created', automation, resultsTo: 'old-channel' },
    {
      kind: 'tool-added',
      botId: 'retired-bot',
      tool: { name: 'Old MCP server', detail: 'Historic configuration', remote: false },
      addedAt: 1
    },
    { kind: 'wait-ended', automation, ending: { kind: 'cancelled', at: 2, actor: 'old-owner' } },
    {
      kind: 'automation-run-not-started',
      run: { runId: 'run-1', automation, trigger: 'event', instructionsLength: 12 },
      actsFor: [],
      error: 'Agent unavailable',
      text: 'Historic instructions',
      at: 2
    },
    {
      kind: 'bot-item-note',
      noteId: 'note-1',
      by: { kind: 'chat', chatId: 'old-chat', title: null, home: true },
      entries: [
        {
          uid: 'entry-1',
          number: 1,
          title: 'Old task',
          status: 'done',
          event: 'closed',
          refs: ['old-ref']
        }
      ]
    }
  ]
  const state = createJournalReducerState('chat-1', 'epoch-1')
  state.lastSequence = 1
  for (const [index, body] of bodies.entries()) {
    const card = {
      itemId: `item-${index}`,
      revision: 1,
      sequence: 1,
      observedAt: 1,
      body
    }
    const row = {
      seq: 1,
      field: 'items',
      entry_key: JSON.stringify(card.itemId),
      ordinal: 's0000000000000001:0000000000000000',
      deleted: 0
    }
    expect(
      decodeJournalOutcomeItem({ ...row, format: 1, value_json: JSON.stringify(card) })
    ).toEqual(card)
    for (const format of [2, 3] as const) {
      const encoded = encodeJournalOutcomes(
        state,
        [{ path: 'items', key: card.itemId, value: card, deleted: false, reinsert: false }],
        journalOutcomeScalars(state),
        (_key, value) => value,
        format
      )
      expect(encoded.values).toHaveLength(1)
      expect(
        decodeJournalOutcomeItem({ ...row, format, value_json: encoded.values[0]!.json })
      ).toEqual(card)
    }
  }
})
