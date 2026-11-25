import { useRef } from 'react'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { StructuredPromptItem } from '../../../../../shared/agent-session/view/structured-agent-session-message-projection'
import { NativeChatStructuredPromptCard } from './NativeChatStructuredPromptCard'
import { nativeChatAppearanceStyle } from '../appearance/native-chat-appearance-style'

const prompts: StructuredPromptItem[] = [
  'Which branch should I use?',
  'Which layout should ship?'
].map((question, index) => ({
  itemId: `question-${index + 1}`,
  revision: 0,
  sequence: index + 1,
  observedAt: 1,
  body: {
    kind: 'question',
    question,
    options: [
      { id: 'compact', label: 'Compact' },
      { id: 'roomy', label: 'Roomy' }
    ],
    resolution: { state: 'pending', selectedOptionId: null, resolvedAt: null, resolvedBy: null }
  }
}))

function Question({ second = false }: { second?: boolean }) {
  const prompt = prompts[second ? 1 : 0] ?? null
  const input = useRef<HTMLTextAreaElement>(null)
  return (
    <div
      className="native-chat-appearance bg-chat-canvas p-4"
      style={nativeChatAppearanceStyle({})}
    >
      <NativeChatStructuredPromptCard
        prompt={prompt}
        promptResponse={{ holds: () => false, respond: async () => null }}
        onCancel={() => {}}
        shouldFocus={false}
        answerInputRef={input}
      />
    </div>
  )
}

export const before = defineFixture({
  width: 560,
  render: () => <Question />
})
export const secondQuestion = defineFixture({
  width: 560,
  render: () => <Question second />
})
