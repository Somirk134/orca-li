import { useEffect, type RefObject } from 'react'
import type { TextInputInstance } from 'react-native'
import { isNewerApprovalSubject } from '../../../../../../src/shared/agent-session/requests/prompts/agent-session-approval-subject'
import type { AskPrompt } from '../../../../../../src/shared/native-chat/input/questions/native-chat-ask-types'
import type { MobileChatPermission } from './mobile-native-chat-permission'

// Answerable prompt cards own input while preserving the composer draft.
export function useMobileNativeChatPromptInputOwner(
  {
    promptShown,
    ask,
    askRequiresTerminal,
    permission
  }: {
    promptShown: boolean
    ask?: AskPrompt | null
    askRequiresTerminal: boolean
    permission?: MobileChatPermission | null
  },
  composerInputRef: RefObject<TextInputInstance | null> | undefined
): boolean {
  const owns =
    promptShown &&
    (ask != null ? !askRequiresTerminal : !isNewerApprovalSubject(permission?.subject))
  useEffect(() => {
    if (owns) {
      composerInputRef?.current?.blur()
    }
  }, [owns, composerInputRef])
  return owns
}
