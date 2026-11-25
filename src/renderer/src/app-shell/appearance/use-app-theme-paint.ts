import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useShallow } from 'zustand/react/shallow'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import { MATCH_TERMINAL_APP_THEME } from '../../../../shared/settings/appearance-settings'
import { useAppStore } from '../../store'
import { useDocumentDarkTheme, useSettingsDarkTheme } from '@/hooks/theme/use-document-dark-theme'
import { useSystemPrefersDark } from '@/hooks/theme/use-system-prefers-dark'
import {
  applyCachedAppTheme,
  applyDocumentTheme,
  applyAppTheme,
  readCachedAppTheme,
  resolveDocumentTheme
} from './document-theme'
import { browserColorProbe } from './app-theme-tokens'
import {
  resolvePaintedTheme,
  synthesizeTerminalAppTheme,
  type TerminalAppTheme
} from './terminal-app-theme'

/** The Match Terminal app theme while the requested mode's slot selects it, else null. */
function useTerminalAppTheme(selected: boolean): TerminalAppTheme | null {
  const systemPrefersDark = useSystemPrefersDark()
  // Why only these fields: unrelated settings writes must not re-derive and repaint the theme.
  const inputs = useAppStore(
    useShallow((s) =>
      selected && s.settings
        ? {
            theme: s.settings.theme,
            terminalThemeDark: s.settings.terminalThemeDark,
            terminalThemeLight: s.settings.terminalThemeLight,
            terminalUseSeparateLightTheme: s.settings.terminalUseSeparateLightTheme,
            terminalCustomThemes: s.settings.terminalCustomThemes,
            terminalColorOverrides: s.settings.terminalColorOverrides,
            terminalColorOverridesLight: s.settings.terminalColorOverridesLight
          }
        : null
    )
  )
  return useMemo(
    () =>
      inputs ? synthesizeTerminalAppTheme(inputs, systemPrefersDark, browserColorProbe) : null,
    [inputs, systemPrefersDark]
  )
}

export type AppThemePaintState = {
  theme: GlobalSettings['theme'] | undefined
  dark: boolean
  requestedDark: boolean
  appTheme: TerminalAppTheme | null
  ready: boolean
  /** The tokens the app theme painted, after its contrast check. */
  appPainted: RefObject<Readonly<Record<string, string>>>
}

/** Paints the selected app appearance and color mode.
 *  Every Orca window runs this, so pop-outs follow the main window's theme. */
export function useAppThemePaint(): AppThemePaintState {
  const theme = useAppStore((s) => s.settings?.theme)
  const requestedDark = useSettingsDarkTheme()
  const dark = useDocumentDarkTheme()
  const selected = useAppStore((s) =>
    requestedDark ? s.settings?.appThemeDark : s.settings?.appThemeLight
  )
  const matchTerminal = selected === MATCH_TERMINAL_APP_THEME
  const terminalTheme = useTerminalAppTheme(matchTerminal)
  const appTheme = matchTerminal ? terminalTheme : null
  const ready = theme !== undefined
  const appPainted = useRef<Readonly<Record<string, string>>>({})

  useEffect(() => {
    if (theme) {
      // Why the painted mode: Match Terminal may show a terminal theme of the other mode.
      applyDocumentTheme(dark ? 'dark' : 'light')
    }
  }, [theme, dark])

  useEffect(() => {
    // Why theme too: contrast is checked against the built-ins of the current mode.
    if (ready && theme) {
      appPainted.current = applyAppTheme(appTheme)
    }
  }, [appTheme, ready, theme, dark])

  return {
    theme,
    dark,
    requestedDark,
    appTheme,
    ready,
    appPainted
  }
}

/** First paint of a pop-out window: its mode, and its last app theme while settings still pick it.
 *  The cache lives in the window's own in-memory partition, so a first open shows built-ins until
 *  settings load. */
export function applyStartupAppTheme(settings: GlobalSettings | null): void {
  const painted = resolvePaintedTheme(settings)
  applyDocumentTheme(painted, { disableTransitions: false })
  const cached = readCachedAppTheme()
  const requestedDark = resolveDocumentTheme(settings?.theme ?? 'system')
  const selected = requestedDark ? settings?.appThemeDark : settings?.appThemeLight
  if (
    cached &&
    selected === MATCH_TERMINAL_APP_THEME &&
    cached.id === selected &&
    (cached.base === 'dark') === resolveDocumentTheme(painted)
  ) {
    applyCachedAppTheme(cached)
  }
}
