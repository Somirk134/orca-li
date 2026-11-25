import { defineFixture } from '../../../component-fixtures/component-fixture'
import { useAppStore } from '../../../store'
import { useNativeChatAppearanceStyle } from '../appearance/native-chat-appearance-style'
import { NativeChatComposer } from '../composer/NativeChatComposer'
import { NativeChatContextClearFade } from '../conversation/projection/NativeChatContextClearFade'
import { NativeChatEmptyState } from './NativeChatEmptyState'

function WelcomePane({ height }: { height: number }) {
  const settings = useAppStore((state) => state.settings)
  const appearance = useNativeChatAppearanceStyle(settings)
  return (
    <div
      data-welcome-fixture
      className="native-chat-appearance bg-chat-canvas flex min-h-0 w-full flex-col overflow-hidden"
      style={{ ...appearance, height }}
    >
      <div className="relative flex min-h-0 flex-1 flex-col">
        <NativeChatContextClearFade clearing={false}>
          <NativeChatEmptyState kind="empty" agent="antigravity" />
        </NativeChatContextClearFade>
      </div>
      <NativeChatComposer
        terminalTabId="fixture-welcome"
        paneKey="fixture-welcome"
        targetPtyId="fixture-welcome"
        agent="antigravity"
      />
    </div>
  )
}

const pane = (width: number, height: number) =>
  defineFixture({
    width: width + 32,
    render: () => <WelcomePane height={height} />
  })

export const ordinary = pane(817, 600)
export const narrow = pane(260, 225)
export const minimumTerminalSplit = pane(50, 600)
