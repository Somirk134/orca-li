import { normalizeAgentDefaultSurface } from '../../../../shared/native-chat/settings/native-chat-providers'
import { isChatUiLaunchTipTargeted } from '../../../../shared/feature-education/feature-tips'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'

/** Nobody on Chat UI gets the tip; on the terminal, only profiles known to have switched back stay out. */
export function shouldSuppressAutomaticChatUiLaunchTip(
  settings: Pick<GlobalSettings, 'featureEducation' | 'agentDefaultSurface'> | null
): boolean {
  if (normalizeAgentDefaultSurface(settings?.agentDefaultSurface) === 'chat') {
    return true
  }
  // Why: not-switched targeting recorded the profile on Chat UI, so on the terminal now it switched back.
  const targeting = settings?.featureEducation?.chatUiLaunchTipTargeting
  return (
    isChatUiLaunchTipTargeted(settings?.featureEducation) &&
    targeting?.mode === 'not-switched' &&
    targeting.eligible !== true
  )
}
