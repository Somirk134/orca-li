import { defineFixture } from '../../../component-fixtures/component-fixture'
import { useAppStore } from '@/store'
import { NativeChatMessageTranslation } from './NativeChatMessageTranslation'

let requests = 0
function setup(): void {
  requests = 0
  const settings = useAppStore.getState().settings
  if (!settings) {
    throw new Error('Missing fixture settings')
  }
  useAppStore.setState({
    settings: {
      ...settings,
      nativeChatTranslationEnabled: true,
      nativeChatTranslationTargetLanguage: 'zh'
    }
  })
  window.api.chatTranslation.translate = async () => {
    requests++
    return { text: '已修复 `src/app.ts`，检查已通过。' }
  }
}
function Preview(): React.JSX.Element {
  return (
    <div className="native-chat-appearance p-4 text-sm text-chat-foreground">
      <NativeChatMessageTranslation text="Fixed `src/app.ts`. The checks passed.">
        {(text) => <p>{text}</p>}
      </NativeChatMessageTranslation>
    </div>
  )
}
export const original = defineFixture({ width: 640, setup, render: () => <Preview /> })
export const translated = defineFixture({
  width: 390,
  setup,
  render: () => <Preview />,
  interact: async (frame) => {
    if (requests !== 0) {
      throw new Error('Message translation must be explicit')
    }
    frame.querySelector('button')?.click()
    await new Promise(requestAnimationFrame)
    if (!frame.textContent?.includes('已修复') || Number(requests) !== 1) {
      throw new Error('Translation did not replace displayed prose')
    }
    frame.querySelector('button')?.click()
    await new Promise(requestAnimationFrame)
    if (!frame.textContent?.includes('Fixed')) {
      throw new Error('Original text was not retained')
    }
    frame.querySelector('button')?.click()
    await new Promise(requestAnimationFrame)
    if (Number(requests) !== 1 || !frame.textContent?.includes('已修复')) {
      throw new Error('Toggling should reuse the translation')
    }
  }
})
