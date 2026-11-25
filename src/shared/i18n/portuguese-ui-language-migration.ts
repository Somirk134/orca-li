import type { GlobalSettings } from '../settings/global-settings-types'
import { normalizeUiLanguage } from './ui-language'
import { retireAppPluginSettings } from '../settings/retired-app-plugin-settings'

type PortugueseUiLanguageSettings = Pick<
  GlobalSettings,
  'uiLanguage' | 'uiLanguagePortugueseMigrationApplied'
>

export function migratePortugueseUiLanguageOnLoad(
  settings: Partial<PortugueseUiLanguageSettings> | undefined
): PortugueseUiLanguageSettings {
  const current = retireAppPluginSettings(settings)
  return {
    uiLanguage: normalizeUiLanguage(current.uiLanguage),
    uiLanguagePortugueseMigrationApplied: true
  }
}
