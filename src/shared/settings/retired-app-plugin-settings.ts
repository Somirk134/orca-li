import type { GlobalSettings } from './global-settings-types'
import { normalizeAppearanceSettings } from './appearance-settings'
import { normalizeUiLanguage } from '../i18n/ui-language'
import {
  DEFAULT_TERMINAL_THEME_DARK,
  DEFAULT_TERMINAL_THEME_LIGHT
} from '../terminal-themes/terminal-theme-selection'
import {
  hasUsableTerminalThemeColors,
  normalizeTerminalColorOverrides
} from '../terminal-themes/terminal-custom-themes'
import { splitLegacyTerminalColorOverrides } from '../terminal-themes/terminal-color-overrides'

const RETIRED_APP_PLUGIN_SETTINGS = [
  'pluginAppTheme',
  'pluginAppThemeLight',
  'pluginAppThemeDark',
  'pluginIconTheme',
  'themeBeforePlugin',
  'terminalPluginPalettes',
  'pluginSystemEnabled',
  'pluginSystemDefaultedOn',
  'disabledPlugins',
  'pluginConsents',
  'devPluginPaths',
  'pluginReplacementsOff',
  'pluginExternalHostGrants',
  'pluginFullAccessEnabled',
  'experimentalPluginIsolatedFrames',
  'pluginFileTypeSuggestions',
  'pluginDismissedFileTypes',
  'pluginUpdatePolicy',
  'uiLanguageBeforePlugin',
  'languagePackSuggestionShown'
] as const

export function retireAppPluginSettings(
  input: Partial<GlobalSettings> | undefined
): Partial<GlobalSettings> {
  const saved: Partial<GlobalSettings> & Record<string, unknown> = input ?? {}
  const current = { ...saved }
  for (const key of RETIRED_APP_PLUGIN_SETTINGS) {
    delete current[key]
  }
  for (const [key, retiredKey] of [
    ['appThemeLight', 'pluginAppThemeLight'],
    ['appThemeDark', 'pluginAppThemeDark']
  ] as const) {
    if (!(key in saved) && retiredKey in saved) {
      current[key] = saved[retiredKey] === 'match-terminal' ? 'match-terminal' : null
    }
  }
  if (
    typeof saved.pluginAppTheme === 'string' &&
    (saved.themeBeforePlugin === 'system' ||
      saved.themeBeforePlugin === 'light' ||
      saved.themeBeforePlugin === 'dark')
  ) {
    current.theme = saved.themeBeforePlugin
  }
  Object.assign(current, normalizeAppearanceSettings(current))
  const savedLanguage: unknown = saved.uiLanguage
  if (typeof savedLanguage === 'string' && savedLanguage.startsWith('plugin:')) {
    current.uiLanguage =
      savedLanguage === 'plugin:stablyai.orca-portuguese/pt-BR'
        ? 'pt'
        : normalizeUiLanguage(saved.uiLanguageBeforePlugin)
  }
  const retiredTerminalTheme = [saved.terminalThemeDark, saved.terminalThemeLight].some(
    (selection) => typeof selection === 'string' && selection.startsWith('plugin:')
  )
  if (retiredTerminalTheme) {
    Object.assign(current, splitLegacyTerminalColorOverrides(saved))
    for (const slot of ['dark', 'light'] as const) {
      const selectionKey = slot === 'dark' ? 'terminalThemeDark' : 'terminalThemeLight'
      const overrideKey = slot === 'dark' ? 'terminalColorOverrides' : 'terminalColorOverridesLight'
      const selection = saved[selectionKey]
      if (typeof selection !== 'string' || !selection.startsWith('plugin:')) {
        continue
      }
      const palette: unknown = Array.isArray(saved.terminalPluginPalettes)
        ? saved.terminalPluginPalettes.find(
            (entry: unknown) =>
              typeof entry === 'object' && entry !== null && 'id' in entry && entry.id === selection
          )
        : undefined
      const colors = normalizeTerminalColorOverrides(
        typeof palette === 'object' && palette !== null && 'colors' in palette
          ? palette.colors
          : undefined
      )
      const sourceKey = selection.slice('plugin:'.length, selection.lastIndexOf('/'))
      const disabled =
        saved.pluginSystemEnabled === false ||
        (Array.isArray(saved.disabledPlugins) && saved.disabledPlugins.includes(sourceKey))
      const retainedColors = !disabled && hasUsableTerminalThemeColors(colors) ? colors : {}
      current[selectionKey] =
        slot === 'dark' ? DEFAULT_TERMINAL_THEME_DARK : DEFAULT_TERMINAL_THEME_LIGHT
      current[overrideKey] = {
        ...retainedColors,
        ...normalizeTerminalColorOverrides(current[overrideKey])
      }
    }
  }
  return current
}
