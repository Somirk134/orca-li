import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import Database from '../../sqlite/sync-database'
import { messageFixture } from './journal-sql-message.test-fixture'
import { agentJournalSubmissionKey } from '../../../shared/agent-session/journal/agent-session-journal-item-key'
import { isAdmissibleAgentJournalRenderItem } from '../../../shared/agent-session/journal/agent-session-journal-schemas'
import { projectStructuredItemToNativeChat } from '../../../shared/agent-session/view/structured-agent-session-projection'
import {
  agentSessionSendBodyFingerprint,
  structuredAgentSessionMessageSendMutation,
  structuredAgentSessionSendBody
} from '../../../shared/agent-session/requests/structured-agent-session-send-mutation'
import { queuedMessageWithEdit } from '../../../shared/native-chat/input/queued-messages/queued-message-edit'
import { SendBody } from '../../../shared/rpc-contract/structured-agent-session/structured-agent-session-message-params'

it('retains a reviewed original through provider echoes and restart, discarding it when the message is edited', async () => {
  const root = mkdtempSync(join(tmpdir(), 'orca-translated-journal-'))
  const filename = join(root, 'journal.sqlite')
  const db = new Database(filename)
  try {
    const translation = {
      originalText: '请检查 `src/main.ts`。',
      submittedText: 'Inspect `src/main.ts`.'
    }
    const body = structuredAgentSessionSendBody(translation.submittedText, [], [], translation)
    const plain = structuredAgentSessionSendBody(translation.submittedText, [])
    expect(SendBody.safeParse(body).success).toBe(true)
    expect(
      SendBody.safeParse({ ...body, translation: { ...translation, submittedText: 'other' } })
        .success
    ).toBe(false)
    expect(agentSessionSendBodyFingerprint('chat', body)).toBe(
      agentSessionSendBodyFingerprint('chat', plain)
    )
    const mutation = (message: typeof body) =>
      structuredAgentSessionMessageSendMutation({
        sessionId: 'chat',
        clientOperationId: 'send',
        expectedRuntimeFence: 1,
        body: message
      }).envelope.payloadFingerprint
    expect(mutation(body)).not.toBe(mutation(plain))
    const fixture = messageFixture(db)
    fixture.seedSend(body)
    await fixture.commit({
      kind: 'item',
      identity: { provider: 'claude', sessionId: 'chat', uuid: 'echo' },
      body: plain,
      options: { fence: 1, turnScope: { kind: 'thread' } }
    })
    expect(db.prepare('SELECT COUNT(*) AS count FROM journal_items').get()?.count).toBe(1)
    expect(fixture.item(agentJournalSubmissionKey('send'))?.body).toEqual(body)
    expect(queuedMessageWithEdit(body, { text: translation.submittedText })).toEqual({
      ok: true,
      body
    })
    const edited = queuedMessageWithEdit(body, { text: 'Updated request.' })
    expect(edited.ok && edited.body.translation).toBeUndefined()
  } finally {
    db.close()
  }
  const reopened = new Database(filename)
  try {
    const row = reopened.prepare('SELECT payload_json FROM journal_items').get()
    const item: unknown = JSON.parse(String(row?.payload_json))
    if (!isAdmissibleAgentJournalRenderItem(item)) {
      throw new Error('Saved translation journal item is invalid')
    }
    expect(projectStructuredItemToNativeChat(item)?.translation).toEqual({
      originalText: '请检查 `src/main.ts`。',
      submittedText: 'Inspect `src/main.ts`.'
    })
  } finally {
    reopened.close()
    rmSync(root, { recursive: true, force: true })
  }
})
