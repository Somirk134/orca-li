import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import {
  openNativeChatEditDraft,
  readNativeChatComposerDraft,
  updateNativeChatComposerDraft
} from '../drafts/native-chat-composer-draft-store'
import { useNativeChatStructuredComposerSend } from '../composer/submit/use-native-chat-structured-composer-send'
import { useNativeChatPtyComposerSend } from '../composer/submit/use-native-chat-pty-composer-send'
import { useNativeChatTranslationReview } from '../composer/submit/use-native-chat-translation-review'
import type { NativeChatStructuredComposerTransport } from '../composer/submit/native-chat-structured-composer-transport'

const scope = 'bilingual-reviewed-send-fixture'
const original = '修复当前问题'
const translated = 'Fix the current issue'
let writes: string[] = []
let structuredSends = 0
const noAction = (): void => {}
const transport: NativeChatStructuredComposerTransport = {
  sessionId: 'fixture-session',
  runtime: 'local',
  runtimeEnvironmentId: null,
  capturePresentation: () => () => true,
  dispatchCommand: async () => ({ handled: false, accepted: false, error: null }),
  optionSnapshot: [],
  optionsSurface: {
    getSnapshot: () => [],
    setOption: async () => ({ snapshot: [] }),
    invokeAction: async () => ({ snapshot: [] }),
    subscribe: () => noAction
  },
  onError: (error) => {
    if (error) {
      throw new Error(error)
    }
  },
  send: (text, attachments, request) => {
    if (
      text !== translated ||
      attachments.length ||
      request?.translation?.originalText !== original ||
      request.translation.submittedText !== translated
    ) {
      throw new Error('Reviewed provenance was not preserved')
    }
    structuredSends++
    return true
  }
}

function Preview({ pty = false }: { pty?: boolean }): React.JSX.Element {
  const [draft, setDraftState] = useState(original)
  const [notice, setNotice] = useState<string | null>(null)
  const setDraft = (text: string): void => {
    updateNativeChatComposerDraft(scope, { text }, 'immediate')
    setDraftState(text)
  }
  const [caret, setCaret] = useState(original.length)
  const sendStructured = useNativeChatStructuredComposerSend({
    agent: 'codex',
    draftScopeKey: scope,
    imageAttachments: [],
    structuredTransport: transport,
    isComposing: () => false,
    clearSkillOrigin: noAction,
    setDraft,
    setCaret
  })
  const { sendReviewedPty } = useNativeChatPtyComposerSend({
    paneKey: 'bilingual-fixture-pane',
    agent: 'codex',
    draft,
    draftScopeKey: scope,
    imageAttachments: [],
    disabled: false,
    isDispatchingSessionOption: false,
    launchDraftResolved: true,
    readTerminalDraft: () => '',
    resolveTarget: () => ({ ptyId: 'bilingual-fixture-pty' }),
    classifySend: () => 'chat',
    sessionOptionsSurface: null,
    terminalTabId: 'bilingual-fixture-tab',
    trackPendingSend: noAction,
    setDraft,
    setCaret,
    clearSkillOrigin: noAction,
    clearImageAttachments: noAction,
    setNotice
  })
  const { translationReview, sendReviewed } = useNativeChatTranslationReview({
    draft,
    draftScopeKey: scope,
    imageAttachments: [],
    disabled: false,
    presentationKey: 'fixture',
    structuredTransport: pty ? undefined : transport,
    sendStructured,
    sendReviewedPty
  })
  return (
    <div className="native-chat-appearance space-y-3 p-4 text-sm text-chat-foreground">
      <p data-fixture-draft>{draft || 'Draft cleared'}</p>
      <span hidden>{caret}</span>
      <Button
        onClick={() =>
          void sendReviewed(translationReview, translated).then((accepted) =>
            setNotice(accepted ? 'Accepted' : 'Refused')
          )
        }
      >
        Send reviewed
      </Button>
      <Button
        variant="outline"
        onClick={() => {
          updateNativeChatComposerDraft(scope, { text: '新草稿' }, 'immediate')
          void sendReviewed(translationReview, translated).then((accepted) => {
            if (accepted || readNativeChatComposerDraft(scope).text !== '新草稿') {
              throw new Error('Stale review consumed a changed draft')
            }
            setDraftState('新草稿')
            setNotice('Stale review refused')
          })
        }}
      >
        Send stale review
      </Button>
      <p role="status">{notice}</p>
    </div>
  )
}

function setup(): void {
  writes = []
  structuredSends = 0
  openNativeChatEditDraft(scope, { text: original, images: [] })
  window.api.pty.write = () => {
    throw new Error('Reviewed sends must use a durable ticket')
  }
  window.api.nativeChat.preparePtyTranslation = async (input) => {
    if (
      input.translation.originalText !== original ||
      input.translation.submittedText !== translated
    ) {
      throw new Error('Missing durable original')
    }
    return { token: 'fixture-ticket' }
  }
  window.api.nativeChat.writePtyTranslation = async ({ token, data }) => {
    if (token !== 'fixture-ticket') {
      throw new Error('Missing write ticket')
    }
    writes.push(data)
    return true
  }
  window.api.nativeChat.settlePtyTranslation = async () => {}
}
async function send(frame: HTMLElement): Promise<void> {
  Array.from(frame.querySelectorAll('button'))
    .find((button) => button.textContent === 'Send reviewed')
    ?.click()
  await new Promise(requestAnimationFrame)
  if (
    !frame.querySelector('[data-fixture-draft]')?.textContent?.includes('Draft cleared') ||
    frame.querySelector('[role="status"]')?.textContent !== 'Accepted'
  ) {
    throw new Error('Accepted review did not clear the original draft')
  }
}
export const structured = defineFixture({
  width: 640,
  setup,
  render: () => <Preview />,
  interact: async (frame) => {
    await send(frame)
    if (structuredSends !== 1) {
      throw new Error('Structured review was not sent')
    }
  }
})
export const pty = defineFixture({
  width: 640,
  setup,
  render: () => <Preview pty />,
  interact: async (frame) => {
    await send(frame)
    if (!writes.some((text) => text.includes(translated))) {
      throw new Error('PTY did not receive the reviewed translation')
    }
  }
})
export const staleDraft = defineFixture({
  width: 390,
  setup,
  render: () => <Preview />,
  interact: async (frame) => {
    Array.from(frame.querySelectorAll('button'))
      .find((button) => button.textContent === 'Send stale review')
      ?.click()
    await new Promise(requestAnimationFrame)
    if (structuredSends !== 0 || !frame.textContent?.includes('Stale review refused')) {
      throw new Error('Stale review was not refused')
    }
  }
})

export const ptyUnavailable = defineFixture({
  width: 390,
  setup: () => {
    setup()
    window.api.nativeChat.preparePtyTranslation = undefined
  },
  render: () => <Preview pty />,
  interact: async (frame) => {
    Array.from(frame.querySelectorAll('button'))
      .find((button) => button.textContent === 'Send reviewed')
      ?.click()
    await new Promise(requestAnimationFrame)
    if (
      writes.length ||
      !frame.querySelector('[data-fixture-draft]')?.textContent?.includes(original) ||
      frame.querySelector('[role="status"]')?.textContent !== 'Refused'
    ) {
      throw new Error('Unavailable host consumed the draft')
    }
  }
})
