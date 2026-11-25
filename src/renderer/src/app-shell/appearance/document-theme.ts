import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import {
  APP_THEME_TOKENS,
  type AppThemeRegistration
} from '../../../../shared/settings/app-theme-tokens'
import {
  browserColorProbe,
  HOST_PILL_OUTLINE_MIX_TOKEN,
  hostPillOutlineMix,
  safeAppThemeTokens,
  type ColorProbe
} from './app-theme-tokens'
import { CHAT_SELECTION_MIX_TOKEN, chatSelectionMix } from './chat-selection-mix'
import { noticeSurfaceTokens } from './notice-surface-tokens'
import { tabContrastTokens } from './tab-contrast-mix'
import { themeAccentButtonTokens } from './theme-accent-button-tokens'

export type DocumentThemePreference = GlobalSettings['theme']

export const THEME_TRANSITION_DISABLED_CLASS = 'theme-transition-disabled'

const DARK_MODE_QUERY = '(prefers-color-scheme: dark)'

type ThemeClassList = {
  add: (...tokens: string[]) => void
  remove: (...tokens: string[]) => void
  toggle: (token: string, force?: boolean) => boolean
}

type ThemeRoot = {
  classList: ThemeClassList
}

type ThemeMediaMatcher = (query: string) => Pick<MediaQueryList, 'matches'>
type ThemeAnimationFrame = (callback: FrameRequestCallback) => number
type ThemeCancelAnimationFrame = (handle: number) => void

type ApplyDocumentThemeOptions = {
  root?: ThemeRoot
  matchMedia?: ThemeMediaMatcher
  requestAnimationFrame?: ThemeAnimationFrame
  cancelAnimationFrame?: ThemeCancelAnimationFrame
  disableTransitions?: boolean
}

let pendingTransitionDisableFrames: number[] = []

function cancelPendingTransitionDisableFrames(cancelFrame: ThemeCancelAnimationFrame): void {
  for (const frameId of pendingTransitionDisableFrames) {
    cancelFrame(frameId)
  }
  pendingTransitionDisableFrames = []
}

function systemPrefersDark(
  matchMedia: ThemeMediaMatcher = window.matchMedia.bind(window)
): boolean {
  return matchMedia(DARK_MODE_QUERY).matches
}

export function resolveDocumentTheme(
  theme: DocumentThemePreference,
  matchMedia?: ThemeMediaMatcher
): boolean {
  if (theme === 'dark') {
    return true
  }
  if (theme === 'light') {
    return false
  }
  return systemPrefersDark(matchMedia)
}

export function applyDocumentTheme(
  theme: DocumentThemePreference,
  options: ApplyDocumentThemeOptions = {}
): void {
  const root = options.root ?? document.documentElement
  const disableTransitions = options.disableTransitions ?? true
  const shouldUseDarkTheme = resolveDocumentTheme(theme, options.matchMedia)

  if (disableTransitions) {
    root.classList.add(THEME_TRANSITION_DISABLED_CLASS)
  }

  root.classList.toggle('dark', shouldUseDarkTheme)
  // Mirror light for symmetric observation; Tailwind still styles only dark.
  root.classList.toggle('light', !shouldUseDarkTheme)

  if (!disableTransitions) {
    return
  }

  const requestFrame = options.requestAnimationFrame ?? window.requestAnimationFrame.bind(window)
  const cancelFrame = options.cancelAnimationFrame ?? window.cancelAnimationFrame.bind(window)
  cancelPendingTransitionDisableFrames(cancelFrame)

  // Wait two frames for root theme recalculation before restoring transitions to avoid staggered fades.
  const firstFrame = requestFrame(() => {
    pendingTransitionDisableFrames = pendingTransitionDisableFrames.filter(
      (id) => id !== firstFrame
    )
    const secondFrame = requestFrame(() => {
      pendingTransitionDisableFrames = pendingTransitionDisableFrames.filter(
        (id) => id !== secondFrame
      )
      root.classList.remove(THEME_TRANSITION_DISABLED_CLASS)
    })
    pendingTransitionDisableFrames.push(secondFrame)
  })
  pendingTransitionDisableFrames.push(firstFrame)
}

type AppThemeRoot = {
  style: Pick<CSSStyleDeclaration, 'setProperty' | 'removeProperty'>
}

export type CachedAppTheme = {
  id: string
  revision: string
  base: 'light' | 'dark'
  tokens: Record<string, string>
}

/** Tokens synthesized from the selected terminal palette. */
export type AppThemePaint = Pick<AppThemeRegistration, 'base' | 'tokens'> & {
  id: string
  revision: string
}

type AppThemePaintOptions = {
  root?: AppThemeRoot
  probe?: ColorProbe
  /** Built-in token values for the current light/dark mode; read from the document by default. */
  builtIns?: () => Record<string, string>
}

const PUBLIC_TOKENS = new Set<string>(APP_THEME_TOKENS)
const appliedAppTokens = new WeakMap<object, readonly string[]>()
// Paint the saved terminal palette before hydration to avoid a startup flash.
const APP_THEME_CACHE_KEY = 'orca.appTheme.lastApplied'

function setAppTokens(root: AppThemeRoot, tokens: Record<string, string>): void {
  for (const token of appliedAppTokens.get(root) ?? []) {
    if (!tokens[token]) {
      root.style.removeProperty(token)
    }
  }
  for (const [token, value] of Object.entries(tokens)) {
    root.style.setProperty(token, value)
  }
  appliedAppTokens.set(root, Object.keys(tokens))
}

function documentBuiltIns(): Record<string, string> {
  const style = getComputedStyle(document.documentElement)
  const read = (token: string): string => style.getPropertyValue(token).trim()
  return {
    ...Object.fromEntries(APP_THEME_TOKENS.map((token) => [token, read(token)])),
    // Why: chat paints an omitted link color as --callout-note, so the bubble check needs it.
    '--text-link': read('--text-link') || read('--callout-note')
  }
}

// Why: menus and dialogs paint a fixed glass tint, which would ignore the theme's --popover
// (a true-black theme got grey dialogs).
const FLOATING_SURFACE_TOKENS = ['--floating-surface', '--dialog-surface'] as const

function withFloatingSurfaces(tokens: Record<string, string>): Record<string, string> {
  const popover = tokens['--popover']
  return popover
    ? { ...tokens, ...Object.fromEntries(FLOATING_SURFACE_TOKENS.map((token) => [token, popover])) }
    : tokens
}

/** Paints tokens that stay readable over this mode's built-ins; returns what was painted. */
function paintAppTokens(
  { tokens, base }: Pick<CachedAppTheme, 'tokens' | 'base'>,
  options: AppThemePaintOptions
): Record<string, string> {
  const root = options.root ?? document.documentElement
  // Why clear first: built-ins must be read without the previous theme's overrides.
  setAppTokens(root, {})
  const builtIns = (options.builtIns ?? documentBuiltIns)()
  const probe = options.probe ?? browserColorProbe
  const safe = safeAppThemeTokens(tokens, base, builtIns, probe)
  setAppTokens(root, {
    ...withFloatingSurfaces(safe),
    [HOST_PILL_OUTLINE_MIX_TOKEN]: `${hostPillOutlineMix(safe, base, builtIns, probe)}%`,
    [CHAT_SELECTION_MIX_TOKEN]: `${chatSelectionMix(safe, base, builtIns, probe)}%`,
    ...tabContrastTokens(safe, base, builtIns, probe),
    ...noticeSurfaceTokens(safe, base, builtIns, probe),
    ...themeAccentButtonTokens(safe, builtIns, probe)
  })
  return safe
}

function writeCache(storage: Storage | null, cached: CachedAppTheme | null): void {
  try {
    if (cached) {
      storage?.setItem(APP_THEME_CACHE_KEY, JSON.stringify(cached))
    } else {
      storage?.removeItem(APP_THEME_CACHE_KEY)
    }
  } catch {
    // Storage can be full or unavailable; the cache only shortens startup flashes.
  }
}

/** Overlays an app theme's safe tokens and returns them; tokens it no longer sets fall back to
 *  main.css. Call after the document's light/dark mode matches the theme's base. */
export function applyAppTheme(
  theme: AppThemePaint | null,
  options: AppThemePaintOptions & { storage?: Storage | null } = {}
): Record<string, string> {
  const storage = options.storage === undefined ? globalThis.localStorage : options.storage
  if (!theme) {
    setAppTokens(options.root ?? document.documentElement, {})
    writeCache(storage, null)
    return {}
  }
  const tokens = paintAppTokens(theme, options)
  writeCache(storage, { id: theme.id, revision: theme.revision, base: theme.base, tokens })
  return tokens
}

/** The last applied terminal appearance for startup painting. */
export function readCachedAppTheme(
  storage: Storage | null = globalThis.localStorage ?? null
): CachedAppTheme | null {
  try {
    const cached: unknown = JSON.parse(storage?.getItem(APP_THEME_CACHE_KEY) ?? 'null')
    if (
      typeof cached !== 'object' ||
      cached === null ||
      !('id' in cached) ||
      typeof cached.id !== 'string' ||
      !('revision' in cached) ||
      typeof cached.revision !== 'string' ||
      !('base' in cached) ||
      (cached.base !== 'light' && cached.base !== 'dark') ||
      !('tokens' in cached) ||
      typeof cached.tokens !== 'object' ||
      cached.tokens === null
    ) {
      return null
    }
    const tokens = Object.fromEntries(
      Object.entries(cached.tokens).filter(
        (entry): entry is [string, string] =>
          PUBLIC_TOKENS.has(entry[0]) && typeof entry[1] === 'string'
      )
    )
    return { id: cached.id, revision: cached.revision, base: cached.base, tokens }
  } catch {
    return null
  }
}

/** Repaints a cached theme at startup, re-checked against this mode's built-ins. */
export function applyCachedAppTheme(
  cached: CachedAppTheme,
  options: AppThemePaintOptions = {}
): void {
  paintAppTokens(cached, options)
}
