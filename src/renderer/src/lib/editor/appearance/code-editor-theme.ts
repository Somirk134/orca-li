import type { AppThemeTokenColorRule } from '../../../../../shared/settings/app-theme-tokens'
import type { CodeEditorThemeChoice } from '../../../../../shared/settings/appearance-settings'
import { deriveMonacoTheme, type DerivedMonacoTheme } from './derived-monaco-theme'
import type { AppThemePaint } from '../../../app-shell/appearance/document-theme'
import type { ColorProbe } from '../../../app-shell/appearance/app-theme-tokens'

type ThemeBase = 'light' | 'dark'

/** Colors for the code surfaces Orca paints itself (notebook cells, code excerpts, prompt box). */
export type CodeEditorColors = {
  background: string
  foreground: string
  mutedForeground: string
  border: string
}

/** An editor theme chosen apart from the app theme; its base can differ from the app's mode. */
export type CodeEditorThemeOverride = { base: ThemeBase; colors: CodeEditorColors }

export type CodeEditorTheme = {
  /** Null keeps Monaco's built-in vs / vs-dark. */
  monaco: DerivedMonacoTheme | null
  /** Null while the editor follows the app theme. */
  override: CodeEditorThemeOverride | null
}

// Why Monaco's own vs / vs-dark colors: Orca's code surfaces must match what Monaco paints.
const BUILT_IN_COLORS: Record<ThemeBase, CodeEditorColors> = {
  light: {
    background: '#fffffe',
    foreground: '#000000',
    mutedForeground: '#237893',
    border: '#c8c8c8'
  },
  dark: {
    background: '#1e1e1e',
    foreground: '#d4d4d4',
    mutedForeground: '#858585',
    border: '#454545'
  }
}

/** A saved choice's theme; null follows the app, also for a retired theme. */
export function findCodeEditorTheme(
  choice: CodeEditorThemeChoice | null | undefined
): ThemeBase | null {
  if (choice === 'light' || choice === 'dark') {
    return choice
  }
  return null
}

/** The theme every Monaco surface uses for the app's current mode. */
export function resolveCodeEditorTheme(input: {
  dark: boolean
  /** The app theme painted for this mode (Match Terminal's), if any. */
  appTheme:
    | (AppThemePaint & {
        tokenColors?: AppThemeTokenColorRule[]
      })
    | null
  selected: ThemeBase | null
  /** The tokens the app theme painted, after its contrast check. */
  appPainted: Readonly<Record<string, string>>
  /** A painted document CSS variable, for following the app theme. */
  readDocument: (token: string) => string
  probe: ColorProbe
}): CodeEditorTheme {
  const { appTheme, selected } = input
  const appBase: ThemeBase = input.dark ? 'dark' : 'light'
  const sameAsApp = selected === null || (selected === appBase && !appTheme)
  if (sameAsApp) {
    return {
      // Why read the document: a followed editor matches what was painted, built-ins included.
      monaco: appTheme
        ? deriveMonacoTheme({
            base: appTheme.base,
            read: input.readDocument,
            painted: input.appPainted,
            probe: input.probe,
            tokenColors: appTheme.tokenColors
          })
        : null,
      override: null
    }
  }
  return { monaco: null, override: { base: selected, colors: BUILT_IN_COLORS[selected] } }
}

const COLOR_PROPERTIES = [
  ['background', '--code-editor-background'],
  ['foreground', '--code-editor-foreground'],
  ['mutedForeground', '--code-editor-muted-foreground'],
  ['border', '--code-editor-border']
] as const

type CodeEditorColorsRoot = Pick<HTMLElement, 'dataset'> & {
  style: Pick<CSSStyleDeclaration, 'setProperty' | 'removeProperty'>
}

/** Publishes an override's colors on the root; `.code-editor-colors` surfaces read them. */
export function paintCodeEditorColors(
  override: CodeEditorThemeOverride | null,
  root: CodeEditorColorsRoot = document.documentElement
): void {
  for (const [key, property] of COLOR_PROPERTIES) {
    if (override) {
      root.style.setProperty(property, override.colors[key])
    } else {
      root.style.removeProperty(property)
    }
  }
  if (override) {
    root.dataset.codeEditorTheme = override.base
  } else {
    delete root.dataset.codeEditorTheme
  }
}
