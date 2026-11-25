import type { RefObject } from 'react'
import type { TextInputProps, TextInputInstance } from 'react-native'
import { colors } from '../../../../theme/mobile-theme'
import { themedStyleSheet } from '../../../../theme/themed-styles'

export type MobileNativeChatComposerFieldProps = Omit<
  TextInputProps,
  'value' | 'children' | 'onScroll' | 'style'
> & {
  value: string
  skillToken: string | null
  onKeyboardSubmit?: () => void
  /** The page's DOM paste event; native fields have none. */
  onWebPaste?: (event: ClipboardEvent) => void
  ref?: RefObject<TextInputInstance | null>
}

// Use the field’s exact font so the web overlay and transparent textarea occupy identical space.
export const mobileNativeChatComposerSkillStyles = themedStyleSheet(() => ({
  token: {
    color: colors.skillToken,
    backgroundColor: colors.skillTokenSurface
  }
}))
