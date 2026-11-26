import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { NativeChatComposerTranslation } from './NativeChatComposerTranslation'

const original = '请修复 `src/app.ts`，保留附件并运行检查。'
const english = 'Fix `src/app.ts`, keep the attachments, and run the checks.'
let requests = 0
let sends = 0

function TranslationPreview(): React.JSX.Element {
  const [text, setText] = useState(original)
  const [revision, setRevision] = useState(0)
  const [sent, setSent] = useState(false)
  return (
    <div className="native-chat-appearance p-4">
      <NativeChatComposerTranslation
        text={text}
        review={revision}
        disabled={false}
        onSend={async (source, translated) => {
          if (source !== original || translated !== english) {
            throw new Error('Reviewed send changed the reviewed text')
          }
          sends++
          setSent(true)
          return true
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => setText('新的草稿')}>
          Change draft
        </Button>
        <Button variant="outline" size="sm" onClick={() => setRevision(revision + 1)}>
          Change attachment
        </Button>
      </div>
      {sent ? <p role="status">Reviewed translation accepted</p> : null}
    </div>
  )
}

function setup(): void {
  requests = 0
  sends = 0
  window.api.chatTranslation.translate = async ({ text, targetLanguage }) => {
    requests++
    if (text !== original || targetLanguage !== 'en') {
      throw new Error('Unexpected translation request')
    }
    return { text: english }
  }
}

async function review(frame: HTMLElement): Promise<void> {
  if (requests !== 0 || sends !== 0) {
    throw new Error('Translation must require an explicit action')
  }
  frame.querySelector<HTMLButtonElement>('[data-native-chat-translation-review] button')?.click()
  await new Promise(requestAnimationFrame)
  if (
    Number(requests) !== 1 ||
    sends !== 0 ||
    !frame.textContent?.includes('keep the attachments')
  ) {
    throw new Error('Review must precede submission')
  }
}

export const idle = defineFixture({ width: 640, setup, render: () => <TranslationPreview /> })
export const reviewed = defineFixture({
  width: 640,
  setup,
  render: () => <TranslationPreview />,
  interact: review
})
export const narrow = defineFixture({
  width: 360,
  setup,
  render: () => <TranslationPreview />,
  interact: review
})
export const sent = defineFixture({
  width: 640,
  setup,
  render: () => <TranslationPreview />,
  interact: async (frame) => {
    await review(frame)
    const button = Array.from(frame.querySelectorAll('button')).find(
      (item) => item.textContent === 'Send translation'
    )
    if (!button) {
      throw new Error('Missing reviewed send')
    }
    button.click()
    await new Promise(requestAnimationFrame)
    if (sends !== 1 || !frame.textContent?.includes('Reviewed translation accepted')) {
      throw new Error('Reviewed send failed')
    }
  }
})
export const changedAttachment = defineFixture({
  width: 640,
  setup,
  render: () => <TranslationPreview />,
  interact: async (frame) => {
    await review(frame)
    Array.from(frame.querySelectorAll('button'))
      .find((item) => item.textContent === 'Change attachment')
      ?.click()
    await new Promise(requestAnimationFrame)
    if (frame.textContent?.includes('keep the attachments') || sends !== 0) {
      throw new Error('Changed attachments must invalidate review')
    }
  }
})
export const changedWhileTranslating = defineFixture({
  width: 390,
  setup,
  render: () => <TranslationPreview />,
  interact: async (frame) => {
    let finish: ((value: { text: string }) => void) | undefined
    window.api.chatTranslation.translate = () =>
      new Promise((resolve) => {
        finish = resolve
      })
    frame.querySelector<HTMLButtonElement>('[data-native-chat-translation-review] button')?.click()
    await new Promise(requestAnimationFrame)
    Array.from(frame.querySelectorAll('button'))
      .find((item) => item.textContent === 'Change attachment')
      ?.click()
    await new Promise(requestAnimationFrame)
    finish?.({ text: english })
    await new Promise(requestAnimationFrame)
    if (frame.textContent?.includes('keep the attachments') || sends !== 0) {
      throw new Error('Pending translation must not restore a stale review')
    }
  }
})
export const failed = defineFixture({
  width: 390,
  setup: () => {
    setup()
    window.api.chatTranslation.translate = async () => {
      requests++
      throw new Error('Unavailable')
    }
  },
  render: () => <TranslationPreview />,
  interact: async (frame) => {
    frame.querySelector<HTMLButtonElement>('[data-native-chat-translation-review] button')?.click()
    await new Promise(requestAnimationFrame)
    if (!frame.querySelector('[role="alert"]') || sends !== 0) {
      throw new Error('Translation failure must preserve the draft')
    }
  }
})
