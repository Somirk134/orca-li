import { StyleSheet, Text, View } from 'react-native'
import { composerInputStyles } from '../../../../components/composer-input/composer-input-styles'
import {
  mobileNativeChatComposerSkillStyles as skillStyles,
  type MobileNativeChatComposerFieldProps
} from './mobile-native-chat-composer-field-skill'

function withoutHeightCap<T extends { maxHeight?: unknown }>({ maxHeight: _cap, ...style }: T) {
  return style
}

function TokenText({ text, skillToken }: { text: string; skillToken: string | null }) {
  if (!skillToken || !text.startsWith(skillToken)) {
    return text
  }
  return (
    <>
      <Text style={skillStyles.token}>{skillToken}</Text>
      {text.slice(skillToken.length)}
    </>
  )
}

// A styled copy drawn over the field while the field's own text is hidden.
export function MobileNativeChatComposerFieldCopy({
  value,
  skillToken,
  scrollTop
}: Pick<MobileNativeChatComposerFieldProps, 'value' | 'skillToken'> & {
  scrollTop: number
}) {
  const copyStyle = withoutHeightCap(StyleSheet.flatten(composerInputStyles.messageText) ?? {})
  return (
    <View pointerEvents="none" aria-hidden style={StyleSheet.absoluteFill}>
      <Text style={[copyStyle, { transform: [{ translateY: -scrollTop }] }]}>
        <TokenText text={value} skillToken={skillToken} />
      </Text>
    </View>
  )
}
