import type React from 'react'
import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'
import {
  appThemeSlotUpdate,
  editorThemeSlotUpdate,
  MATCH_TERMINAL_APP_THEME
} from '../../../../../../shared/settings/appearance-settings'
import { SettingsSearchableSelect } from '../../form-controls/SettingsSearchableSelect'
import { SettingsSegmentedControl } from '../../form-controls/SettingsFormControls'
import { useTranslate } from '@/i18n/use-translate'
import { findCodeEditorTheme } from '@/lib/editor/appearance/code-editor-theme'

type ThemeControlProps = {
  label: string
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}

export function AppearanceThemeControl({
  label,
  settings,
  updateSettings,
  applyTheme
}: ThemeControlProps & {
  applyTheme: (theme: GlobalSettings['theme']) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <SettingsSegmentedControl
      ariaLabel={label}
      value={settings.theme}
      onChange={(theme) => {
        updateSettings({ theme })
        applyTheme(theme)
      }}
      options={[
        {
          value: 'system',
          label: t('auto.components.settings.AppearancePane.fb0e0b4453', 'System')
        },
        { value: 'dark', label: t('auto.components.settings.AppearancePane.7d26ccabe8', 'Dark') },
        { value: 'light', label: t('auto.components.settings.AppearancePane.fd89b5487c', 'Light') }
      ]}
    />
  )
}

export function AppearanceThemeSlotSelect({
  base,
  label,
  settings,
  updateSettings
}: ThemeControlProps & { base: 'light' | 'dark' }): React.JSX.Element {
  const t = useTranslate()
  const selected = base === 'dark' ? settings.appThemeDark : settings.appThemeLight
  return (
    <SettingsSearchableSelect
      ariaLabel={label}
      value={selected === MATCH_TERMINAL_APP_THEME ? selected : 'built-in'}
      onValueChange={(value) =>
        updateSettings(
          appThemeSlotUpdate(
            base,
            value === MATCH_TERMINAL_APP_THEME ? MATCH_TERMINAL_APP_THEME : null
          )
        )
      }
      searchPlaceholder={t(
        'auto.components.settings.AppearanceThemeControl.searchThemes',
        'Search themes…'
      )}
      groups={[
        {
          key: 'built-in',
          options: [
            { value: 'built-in', label: t('settings.appearance.theme.builtIn', 'Built-in') },
            {
              value: MATCH_TERMINAL_APP_THEME,
              label: t(
                'auto.components.settings.AppearanceThemeControl.7ad388ec82',
                'Match terminal'
              )
            }
          ]
        }
      ]}
    />
  )
}

export function CodeEditorThemeSelect({
  base,
  label,
  settings,
  updateSettings
}: ThemeControlProps & { base: 'light' | 'dark' }): React.JSX.Element {
  const t = useTranslate()
  const selected = findCodeEditorTheme(
    base === 'dark' ? settings.editorThemeDark : settings.editorThemeLight
  )
  return (
    <SettingsSearchableSelect
      ariaLabel={label}
      value={selected ?? 'follow-app'}
      onValueChange={(value) =>
        updateSettings(
          editorThemeSlotUpdate(base, value === 'light' || value === 'dark' ? value : null)
        )
      }
      searchPlaceholder={t(
        'auto.components.settings.AppearanceThemeControl.searchThemes',
        'Search themes…'
      )}
      groups={[
        {
          key: 'built-in',
          options: [
            {
              value: 'follow-app',
              label: t('settings.appearance.editorTheme.followApp', 'Same as app theme')
            },
            {
              value: 'light',
              label: t('auto.components.settings.AppearancePane.fd89b5487c', 'Light')
            },
            {
              value: 'dark',
              label: t('auto.components.settings.AppearancePane.7d26ccabe8', 'Dark')
            }
          ]
        }
      ]}
    />
  )
}
