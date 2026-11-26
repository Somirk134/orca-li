import { randomUUID } from 'node:crypto'
import { realpath } from 'node:fs/promises'
import type {
  NativeChatPtyTranslationPrepare,
  NativeChatPtyTranslationSettle,
  NativeChatPtyTranslationWrite
} from '../../../shared/native-chat/translation/native-chat-pty-translation'
import { readNativeChatTranscriptTail } from '../transcript-tail-reader'
import { readTerminalSendAcknowledgment } from '../../../shared/terminal/pty/lifecycle/terminal-send-acknowledgment'
import { assertPtyTranslationOwner, resolvePtyTranslationOwner } from './pty-translation-owner'
import { ptyTranslationContent, ptyTranslationRow } from './pty-translation-evidence'
import { refreshPtyTranslationHistory } from './pty-translation-history'
import { transcriptScope } from './pty-translation-transcript-scope'
import type { Runtime } from './pty-translation-runtime'

export {
  enrichPtyTranslationMessages,
  subscribePtyTranslationHistory
} from './pty-translation-history'

export async function preparePtyTranslation(
  runtime: Runtime,
  input: NativeChatPtyTranslationPrepare
) {
  const owner = resolvePtyTranslationOwner(runtime, input)
  const records = await runtime.openAgentSessionRecordStore()
  const scope = await transcriptScope(
    records.hostId,
    owner.agent,
    owner.sessionId,
    owner.transcriptPath
  )
  const result = await readNativeChatTranscriptTail({
    agent: owner.agent,
    sessionId: owner.sessionId,
    transcriptPath: owner.transcriptPath,
    limit: 1,
    sourceOrder: true
  })
  if (!('messages' in result)) {
    throw new Error('The provider transcript cannot be verified. Your draft has been kept.')
  }
  const last = result.messages.at(-1)
  const boundary = last ? ptyTranslationRow(last) : null
  if (last && !boundary) {
    throw new Error(
      'This provider does not support durable reviewed sends. Your draft has been kept.'
    )
  }
  const entry = {
    token: randomUUID(),
    transcriptPath: await realpath(owner.transcriptPath),
    owner: { ...owner, scope },
    translation: input.translation,
    content: ptyTranslationContent(input.translation.submittedText, input.imagePaths),
    boundary,
    createdAt: Date.now()
  }
  await records.ptyTranslation({ action: 'prepare', entry })
  assertPtyTranslationOwner(runtime, entry.owner)
  return { token: entry.token }
}

export async function writePtyTranslation(runtime: Runtime, input: NativeChatPtyTranslationWrite) {
  const records = await runtime.openAgentSessionRecordStore()
  const { owner } = await records.ptyTranslation({
    action: 'claim',
    token: input.token,
    sequence: input.sequence,
    now: Date.now()
  })
  if (!owner) {
    throw new Error('The translated send is unavailable on this host.')
  }
  assertPtyTranslationOwner(runtime, owner)
  const send = await runtime.sendTerminal(
    owner.terminal,
    { text: input.data },
    {
      inputKind: 'driving',
      inputSource: 'desktop',
      requireWriteSettlement: true,
      beforeWrite: (ptyId) => assertPtyTranslationOwner(runtime, owner, ptyId)
    }
  )
  const acknowledgment = readTerminalSendAcknowledgment({ send })
  if (acknowledgment === 'unverifiable') {
    throw new Error('The translated write could not be confirmed. It will not be retried.')
  }
  return acknowledgment === 'accepted'
}

export async function settlePtyTranslation(
  runtime: Runtime,
  input: NativeChatPtyTranslationSettle
) {
  const records = await runtime.openAgentSessionRecordStore()
  const { owner } = await records.ptyTranslation({ action: 'settle', ...input })
  if (owner && input.outcome !== 'not-submitted') {
    refreshPtyTranslationHistory(records, owner)
  }
}
