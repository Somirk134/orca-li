import type { BrowserExtensionsBanner } from '../../../../shared/browser/extensions/browser-extensions-banner'
import type { ContextualTourId } from '../../../../shared/feature-education/contextual-tours/contextual-tours'
import type { ActiveTourRenderState } from './ContextualTourOverlaySurface'

/** The step itself carries the default look; an install's saved banner may restyle it. */
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store/index'
import {
  activeBrowserExtensionsBanner,
  browserExtensionsBannerStyle
} from '../../../../shared/browser/extensions/browser-extensions-banner'

/** The step itself carries the default look; an install's saved banner may restyle it. */
export function withBrowserExtensionsBannerLook(
  state: ActiveTourRenderState,
  banner: BrowserExtensionsBanner | undefined
): ActiveTourRenderState {
  if (!banner || banner === 'none') {
    return state
  }
  const { coloredIcons, copy } = browserExtensionsBannerStyle(banner)
  return {
    ...state,
    title:
      copy === 'everyday'
        ? translate(
            'auto.components.contextual.tours.contextual.tour.step.copy.browser.extensions.intro.everydayTitle',
            'Your everyday browser tools, in Orca'
          )
        : state.title,
    control: { kind: 'browser-extension-icons', colored: coloredIcons }
  }
}

export function useBrowserExtensionsBanner(
  activeTourId: ContextualTourId | null,
  renderState: ActiveTourRenderState | null
): ActiveTourRenderState | null {
  const banner = useAppStore((s) =>
    s.activeContextualTourId === 'browser-extensions'
      ? activeBrowserExtensionsBanner(s.settings?.featureEducation?.browserExtensionsBanner)
      : undefined
  )
  return activeTourId === 'browser-extensions' && renderState
    ? withBrowserExtensionsBannerLook(renderState, banner)
    : null
}
