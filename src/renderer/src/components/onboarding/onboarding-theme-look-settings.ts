import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import {
  MATCH_TERMINAL_APP_THEME,
  appThemeSlotUpdate
} from '../../../../shared/settings/appearance-settings'
import {
  hasTerminalColorOverrides,
  TERMINAL_COLOR_OVERRIDES_SETTING
} from '../../../../shared/terminal-themes/terminal-color-overrides'
import { builtInThemeLookId, type ThemeLook, type ThemeLookBase } from './onboarding-theme-looks'

/** Settings a look writes; the rest of GlobalSettings is never touched by a pick. */
export type ThemeLookSettings = Pick<
  GlobalSettings,
  | 'theme'
  | 'appThemeDark'
  | 'appThemeLight'
  | 'terminalThemeDark'
  | 'terminalThemeLight'
  | 'terminalUseSeparateLightTheme'
  | 'terminalColorOverrides'
  | 'terminalColorOverridesLight'
>

function slotTerminalTheme(settings: ThemeLookSettings, base: ThemeLookBase): string {
  return base === 'dark' || !settings.terminalUseSeparateLightTheme
    ? settings.terminalThemeDark
    : settings.terminalThemeLight
}

/** The look a mode's slot holds now, or null when it holds something the step doesn't offer. */
export function selectedThemeLookId(
  settings: ThemeLookSettings,
  base: ThemeLookBase,
  looks: readonly ThemeLook[]
): string | null {
  const app = base === 'dark' ? settings.appThemeDark : settings.appThemeLight
  if (!app) {
    return builtInThemeLookId(base)
  }
  if (app === MATCH_TERMINAL_APP_THEME) {
    const name = slotTerminalTheme(settings, base)
    return (
      looks.find((look) => look.kind === 'terminal' && look.terminalThemeName === name)?.id ?? null
    )
  }
  return null
}

/** One mode's look settings as they were, so a new pick replaces the last one cleanly. */
function slotBaseline(baseline: ThemeLookSettings, base: ThemeLookBase): Partial<GlobalSettings> {
  return base === 'dark'
    ? {
        appThemeDark: baseline.appThemeDark ?? null,
        terminalThemeDark: baseline.terminalThemeDark,
        terminalColorOverrides: baseline.terminalColorOverrides
      }
    : {
        appThemeLight: baseline.appThemeLight ?? null,
        terminalThemeLight: baseline.terminalThemeLight,
        terminalUseSeparateLightTheme: baseline.terminalUseSeparateLightTheme,
        terminalColorOverridesLight: baseline.terminalColorOverridesLight
      }
}

/** The settings write for picking a look: that mode's slot only, starting from the baseline. */
export function themeLookSettingsUpdate(
  look: ThemeLook,
  settings: GlobalSettings,
  baseline: ThemeLookSettings
): Partial<GlobalSettings> {
  const dark = look.base === 'dark'
  let next: Partial<GlobalSettings> = slotBaseline(baseline, look.base)
  if (look.kind === 'built-in') {
    next = { ...next, ...appThemeSlotUpdate(look.base, null) }
  } else {
    const merged = { ...settings, ...next }
    next = {
      ...next,
      ...appThemeSlotUpdate(look.base, MATCH_TERMINAL_APP_THEME),
      ...(dark
        ? { terminalThemeDark: look.terminalThemeName }
        : { terminalThemeLight: look.terminalThemeName, terminalUseSeparateLightTheme: true }),
      // A picked palette must replace its slot's overrides or they mask its colors.
      ...(hasTerminalColorOverrides(merged, look.base)
        ? { [TERMINAL_COLOR_OVERRIDES_SETTING[look.base]]: undefined }
        : {})
    }
  }
  return next
}

export function captureThemeLookSettings(settings: GlobalSettings): ThemeLookSettings {
  return {
    theme: settings.theme,
    appThemeDark: settings.appThemeDark ?? null,
    appThemeLight: settings.appThemeLight ?? null,
    terminalThemeDark: settings.terminalThemeDark,
    terminalThemeLight: settings.terminalThemeLight,
    terminalUseSeparateLightTheme: settings.terminalUseSeparateLightTheme,
    terminalColorOverrides: settings.terminalColorOverrides,
    terminalColorOverridesLight: settings.terminalColorOverridesLight
  }
}
