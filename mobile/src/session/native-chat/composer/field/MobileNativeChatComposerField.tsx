import { StyleSheet, Text, TextInput, View } from 'react-native'
import {
  mobileNativeChatComposerSkillStyles as styles,
  type MobileNativeChatComposerFieldProps
} from './mobile-native-chat-composer-field-skill'
import { useMobileColorScheme } from '../../../../theme/use-mobile-color-scheme'
import { composerInputStyles } from '../../../../components/composer-input/composer-input-styles'

export function MobileNativeChatComposerField({
  value,
  skillToken,
  placeholder,
  ref,
  onKeyboardSubmit: _onKeyboardSubmit,
  onWebPaste: _onWebPaste,
  ...props
}: MobileNativeChatComposerFieldProps) {
  useMobileColorScheme()
  return (
    <View style={frameStyles.frame}>
      {skillToken ? (
        <TextInput
          ref={ref}
          style={composerInputStyles.messageText}
          placeholder={placeholder}
          {...props}
        >
          <Text style={styles.token}>{skillToken}</Text>
          {value.slice(skillToken.length)}
        </TextInput>
      ) : (
        <TextInput
          ref={ref}
          value={value}
          style={composerInputStyles.messageText}
          placeholder={placeholder}
          {...props}
        />
      )}
    </View>
  )
}

const frameStyles = StyleSheet.create({
  frame: {
    width: '100%',
    overflow: 'hidden'
  }
})
