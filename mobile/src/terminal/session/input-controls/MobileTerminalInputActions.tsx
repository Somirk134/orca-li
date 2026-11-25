import { ActivityIndicator, Pressable, type StyleProp, type ViewStyle } from 'react-native'
import { ImagePlus } from 'lucide-react-native'
import { colors } from '../../../theme/mobile-theme'
import {
  COMPOSER_CONTROL_HIT_SLOP,
  composerInputStyles
} from '../../../components/composer-input/composer-input-styles'
import { useMobileTranslation } from '../../../i18n/use-mobile-translation'
import { useMobileColorScheme } from '../../../theme/use-mobile-color-scheme'

type MobileTerminalAttachButtonProps = {
  readonly canSend: boolean
  readonly isAttaching: boolean
  readonly buttonStyle: StyleProp<ViewStyle>
  readonly disabledButtonStyle: StyleProp<ViewStyle>
  readonly onAttachImage: () => void
  readonly onAttachFile: () => void
}

export function MobileTerminalInputActions({
  canSend,
  isAttaching,
  buttonStyle,
  disabledButtonStyle,
  onAttachImage,
  onAttachFile
}: MobileTerminalAttachButtonProps) {
  useMobileColorScheme()
  const t = useMobileTranslation()
  return (
    <Pressable
      style={({ pressed }) => [
        buttonStyle,
        pressed && composerInputStyles.pressed,
        (!canSend || isAttaching) && disabledButtonStyle
      ]}
      disabled={!canSend || isAttaching}
      hitSlop={COMPOSER_CONTROL_HIT_SLOP}
      // Upload through host RPC so remote/SSH terminals attach images the same way as local terminals.
      onPress={onAttachImage}
      onLongPress={onAttachFile}
      delayLongPress={350}
      accessibilityLabel={
        isAttaching
          ? t('session.terminalInputActions.sendingImage', 'Sending image')
          : t('session.terminalInputActions.attachPhoto', 'Attach a photo')
      }
      accessibilityHint={t(
        'session.terminalInputActions.attachFileHint',
        'Long press to attach a file instead'
      )}
    >
      {isAttaching ? (
        <ActivityIndicator size="small" color={colors.textSecondary} />
      ) : (
        <ImagePlus size={17} color={colors.textSecondary} strokeWidth={2.4} />
      )}
    </Pressable>
  )
}
