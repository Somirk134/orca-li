import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import {
  activeBrowserExtensionsBanner,
  type BrowserExtensionsBannerAssignmentReply
} from '../../../../shared/browser/extensions/browser-extensions-banner'

export function assignBrowserExtensionsBanner(
  settings: Pick<GlobalSettings, 'featureEducation'>
): BrowserExtensionsBannerAssignmentReply {
  const banner = activeBrowserExtensionsBanner(settings.featureEducation?.browserExtensionsBanner)
  return banner === undefined ? { status: 'not_enrolled' } : { status: 'active', banner }
}
