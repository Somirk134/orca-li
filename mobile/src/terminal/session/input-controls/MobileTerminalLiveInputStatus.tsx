import { Text, View } from 'react-native'
import { colors, radii, spacing, typography } from '../../../theme/mobile-theme'
import { useMobileColorScheme } from '../../../theme/use-mobile-color-scheme'
import { useMobileTranslation } from '../../../i18n/use-mobile-translation'
import { themedStyleSheet } from '../../../theme/themed-styles'
import { TailClippedText } from '../../../components/list/TailClippedText'

export function MobileTerminalLiveInputStatus({ isAttaching }: { isAttaching: boolean }) {
  useMobileColorScheme()
  const t = useMobileTranslation()
  return isAttaching ? (
    <View style={styles.status} pointerEvents="none">
      <Text style={styles.title} numberOfLines={1}>
        {t('session.terminalLiveInputStatus.uploadingImageTitle', 'Uploading image')}
      </Text>
      <View style={styles.detailLine}>
        <TailClippedText style={styles.detail}>
          {t('session.terminalLiveInputStatus.uploadingImage', 'Uploading image to host')}
        </TailClippedText>
      </View>
    </View>
  ) : null
}

const styles = themedStyleSheet(() => ({
  // Cover the field in place so the dock, and with it the PTY, keeps its height.
  status: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.bgRaised
  },
  title: {
    color: colors.textPrimary,
    fontSize: typography.metaSize,
    fontWeight: '600'
  },
  detailLine: {
    flex: 1
  },
  detail: {
    color: colors.textSecondary,
    fontSize: typography.metaSize,
    fontFamily: typography.monoFamily
  }
}))
