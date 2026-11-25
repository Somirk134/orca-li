import { useEffect } from 'react'
import { applyTerminalAppearance } from './terminal-appearance'
import type { MountedTerminalPaneLifecycleDeps } from '../mounting/terminal-pane-lifecycle-types'
import type { TerminalPaneLifecycleRefs } from '../mounting/use-terminal-pane-lifecycle-refs'

export function useMountedTerminalAppearance(
  deps: Pick<
    MountedTerminalPaneLifecycleDeps,
    | 'mountedManager'
    | 'managerRef'
    | 'settingsRef'
    | 'settings'
    | 'paneTransportsRef'
    | 'effectiveMacOptionAsAltRef'
    | 'paneMode2031Ref'
    | 'paneLastThemeModeRef'
    | 'systemPrefersDark'
    | 'effectiveMacOptionAsAlt'
  >,
  systemPrefersDarkRef: TerminalPaneLifecycleRefs['systemPrefersDarkRef']
): void {
  useEffect(() => {
    const manager = deps.managerRef.current
    const currentSettings = deps.settingsRef.current
    if (
      !deps.mountedManager ||
      manager !== deps.mountedManager ||
      !deps.settings ||
      !currentSettings
    ) {
      return
    }
    applyTerminalAppearance(
      manager,
      currentSettings,
      systemPrefersDarkRef.current,
      deps.paneTransportsRef.current,
      deps.effectiveMacOptionAsAltRef.current,
      deps.paneMode2031Ref.current,
      deps.paneLastThemeModeRef.current
    )
  }, [
    deps.mountedManager,
    deps.settings,
    deps.systemPrefersDark,
    deps.effectiveMacOptionAsAlt,
    deps.managerRef,
    deps.settingsRef,
    deps.paneTransportsRef,
    deps.effectiveMacOptionAsAltRef,
    deps.paneMode2031Ref,
    deps.paneLastThemeModeRef,
    systemPrefersDarkRef
  ])
}
