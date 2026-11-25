import { useEffect } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { buildAppFontFamily } from '@/app-shell/appearance/app-font-family'
import { applyCodeFontSmoothing } from '@/lib/editor/appearance/code-font-smoothing'
import { applyMarkdownCodeFontFamily } from '@/lib/editor/appearance/markdown-code-font'
import { useSplitDividerSetting } from '@/hooks/theme/use-split-divider-setting'
import { rebuildAllTerminalWebglRenderers } from '@/lib/pane-manager/pane-manager-registry'
import {
  findCodeEditorTheme,
  paintCodeEditorColors,
  resolveCodeEditorTheme
} from '../../lib/editor/appearance/code-editor-theme'
import { browserColorProbe } from './app-theme-tokens'
import {
  TINTED_HOST_PILL_OUTLINE_MIX_TOKEN,
  tintedSidebarHostPillOutlineMix
} from './left-sidebar-appearance'
import { useCodeEditorThemeStore } from '../../store/appearance/code-editor-theme'
import { useAppThemePaint } from './use-app-theme-paint'
import { scheduleRuntimeGraphSync } from '../../runtime/sync-runtime-graph/graph-sync-scheduler'
import { useAppStore } from '../../store/index'

export function useDocumentAppearance(): void {
  const { theme, dark, requestedDark, appTheme, ready, appPainted } = useAppThemePaint()
  const editorTheme = findCodeEditorTheme(
    useAppStore((s) => (dark ? s.settings?.editorThemeDark : s.settings?.editorThemeLight))
  )
  useSplitDividerSetting()
  const appFontFamily = useAppStore((s) => s.settings?.appFontFamily)
  const codeFontSmoothing = useAppStore((s) => s.settings?.codeFontSmoothing)
  const editorFontFamily = useAppStore((s) => s.settings?.editorFontFamily)
  const surfaceOpacity = useAppStore((s) => s.settings?.terminalBackgroundOpacity ?? 1)
  useEffect(() => {
    document.documentElement.style.setProperty(
      '--orca-window-surface-opacity',
      String(surfaceOpacity)
    )
  }, [surfaceOpacity])
  useEffect(() => {
    if (theme === 'system') {
      // System theme changes don't mutate the store, so paired terminal colors need an explicit graph republish.
      scheduleRuntimeGraphSync()
    }
    // Why requestedDark: an OS flip can change the terminal palette without changing `dark`.
  }, [theme, dark, requestedDark])

  const sidebarTint = useAppStore(
    useShallow((s) =>
      s.settings
        ? {
            leftSidebarAppearanceMode: s.settings.leftSidebarAppearanceMode,
            leftSidebarTintColor: s.settings.leftSidebarTintColor,
            leftSidebarTintOpacity: s.settings.leftSidebarTintOpacity
          }
        : null
    )
  )
  // Why after useAppThemePaint: the tinted sidebar is the app's text and background as just painted
  // (ready too, since loading the list can replace the startup cache's colors).
  useEffect(() => {
    if (!theme) {
      return
    }
    const root = document.documentElement
    const computed = getComputedStyle(root)
    const outlineMix = tintedSidebarHostPillOutlineMix(
      sidebarTint,
      {
        foreground: computed.getPropertyValue('--foreground').trim(),
        background: computed.getPropertyValue('--background').trim(),
        base: dark ? 'dark' : 'light'
      },
      browserColorProbe
    )
    if (outlineMix === null) {
      root.style.removeProperty(TINTED_HOST_PILL_OUTLINE_MIX_TOKEN)
    } else {
      root.style.setProperty(TINTED_HOST_PILL_OUTLINE_MIX_TOKEN, `${outlineMix}%`)
    }
  }, [appTheme, ready, theme, dark, sidebarTint])

  // A followed editor reads the app colors after they are painted.
  useEffect(() => {
    if (!theme) {
      return
    }
    const computed = getComputedStyle(document.documentElement)
    const codeEditorTheme = resolveCodeEditorTheme({
      dark,
      appTheme,
      selected: editorTheme,
      appPainted: appPainted.current,
      readDocument: (token) => computed.getPropertyValue(token),
      probe: browserColorProbe
    })
    paintCodeEditorColors(codeEditorTheme.override)
    useCodeEditorThemeStore.setState(codeEditorTheme)
  }, [appTheme, appPainted, editorTheme, theme, dark])

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--app-font-family',
      buildAppFontFamily(appFontFamily)
    )
  }, [appFontFamily])

  useEffect(() => {
    applyMarkdownCodeFontFamily(editorFontFamily)
  }, [editorFontFamily])

  useEffect(() => {
    // WebGL glyph atlases keep the smoothing they were created with; rebuild only on a real change.
    if (applyCodeFontSmoothing(codeFontSmoothing)) {
      rebuildAllTerminalWebglRenderers('code-font-smoothing')
    }
  }, [codeFontSmoothing])
}
