import type { GlobalSettings } from './global-settings-types'

export type AppThemeSlotSelection = 'match-terminal'
export type CodeEditorThemeChoice = 'light' | 'dark'
export type AppearanceSettings = {
  appThemeLight?: AppThemeSlotSelection | null
  appThemeDark?: AppThemeSlotSelection | null
  editorThemeLight?: CodeEditorThemeChoice | null
  editorThemeDark?: CodeEditorThemeChoice | null
}

export const MATCH_TERMINAL_APP_THEME = 'match-terminal' satisfies AppThemeSlotSelection

export function appThemeSlotUpdate(
  base: 'light' | 'dark',
  id: AppThemeSlotSelection | null
): Partial<AppearanceSettings> {
  return base === 'dark' ? { appThemeDark: id } : { appThemeLight: id }
}

export function editorThemeSlotUpdate(
  base: 'light' | 'dark',
  choice: CodeEditorThemeChoice | null
): Partial<AppearanceSettings> {
  return base === 'dark' ? { editorThemeDark: choice } : { editorThemeLight: choice }
}

export function normalizeAppearanceSettings(input: {
  [Key in keyof AppearanceSettings]?: unknown
}): Partial<AppearanceSettings> {
  const result: Partial<AppearanceSettings> = {}
  for (const key of ['appThemeLight', 'appThemeDark'] as const) {
    if (key in input) {
      result[key] = input[key] === MATCH_TERMINAL_APP_THEME ? MATCH_TERMINAL_APP_THEME : null
    }
  }
  for (const key of ['editorThemeLight', 'editorThemeDark'] as const) {
    if (key in input) {
      result[key] = input[key] === 'light' || input[key] === 'dark' ? input[key] : null
    }
  }
  return result
}

type MatchTerminalSidebarSettings = Partial<
  Pick<GlobalSettings, 'appThemeLight' | 'appThemeDark' | 'leftSidebarAppearanceMode'>
>

/** Whether stored settings carry the sidebar value from before the app theme slots existed (or
 *  from an older Orca that cleared the slots it didn't understand). */
export function hasLegacyMatchTerminalSidebar(settings: MatchTerminalSidebarSettings): boolean {
  return (
    settings.leftSidebarAppearanceMode === 'match-terminal' &&
    settings.appThemeLight !== MATCH_TERMINAL_APP_THEME &&
    settings.appThemeDark !== MATCH_TERMINAL_APP_THEME
  )
}

/**
 * Keeps the sidebar's "Match Terminal" value in step with the app theme slots. Older Orca only
 * reads the sidebar value, so it is written while a slot matches the terminal; a legacy write of
 * it fills the empty slots, and an explicitly selected slot keeps it.
 */
export function syncLegacyMatchTerminalSidebar(
  settings: MatchTerminalSidebarSettings,
  legacyWrite: boolean
): Required<MatchTerminalSidebarSettings> {
  const slot = (value: AppThemeSlotSelection | null | undefined): AppThemeSlotSelection | null =>
    value ?? (legacyWrite ? MATCH_TERMINAL_APP_THEME : null)
  const appThemeLight = slot(settings.appThemeLight)
  const appThemeDark = slot(settings.appThemeDark)
  const matches =
    appThemeLight === MATCH_TERMINAL_APP_THEME || appThemeDark === MATCH_TERMINAL_APP_THEME
  return {
    appThemeLight,
    appThemeDark,
    leftSidebarAppearanceMode:
      settings.leftSidebarAppearanceMode === 'tinted'
        ? 'tinted'
        : matches
          ? 'match-terminal'
          : 'default'
  }
}

/** The settings write that keeps the sidebar value in step; empty when it touches neither. */
export function legacyMatchTerminalSidebarWrite(
  current: MatchTerminalSidebarSettings,
  updates: Partial<GlobalSettings>
): Partial<GlobalSettings> {
  if (
    !('appThemeLight' in updates) &&
    !('appThemeDark' in updates) &&
    !('leftSidebarAppearanceMode' in updates)
  ) {
    return {}
  }
  // Why slots absent: a full-settings write carries the mirror next to the slots it chose.
  const legacyWrite =
    updates.leftSidebarAppearanceMode === 'match-terminal' &&
    !('appThemeLight' in updates) &&
    !('appThemeDark' in updates)
  return syncLegacyMatchTerminalSidebar({ ...current, ...updates }, legacyWrite)
}
