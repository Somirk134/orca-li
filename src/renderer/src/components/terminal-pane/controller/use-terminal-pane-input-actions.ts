import { useTerminalPrimarySelectionActions } from '../input/selection/use-terminal-primary-selection-actions'
import { useTerminalPaneHeaderActions } from '../titles/use-terminal-pane-header-actions'
import type { TerminalPaneContextController } from './use-terminal-pane-context-actions'

export function useTerminalPaneInputActions(controller: TerminalPaneContextController) {
  const {
    cwd,
    managerRef,
    paneCwdRef,
    paneTransportsRef,
    setTerminalError,
    settingsRef,
    tabId,
    worktreeId
  } = controller
  const {
    terminalShouldHandleMiddleClick,
    handlePrimarySelectionMiddleMouseDown,
    handlePrimarySelectionAuxClick
  } = useTerminalPrimarySelectionActions({
    managerRef,
    paneTransportsRef,
    setTerminalError,
    settingsRef,
    tabId
  })
  const { activatePaneTitleInteraction, splitTerminalPaneFromHeader, beginPaneDragFromHeader } =
    useTerminalPaneHeaderActions({
      managerRef,
      paneTransportsRef,
      paneCwdRef,
      cwd,
      worktreeId,
      tabId
    })

  return {
    terminalShouldHandleMiddleClick,
    handlePrimarySelectionMiddleMouseDown,
    handlePrimarySelectionAuxClick,
    activatePaneTitleInteraction,
    splitTerminalPaneFromHeader,
    beginPaneDragFromHeader
  }
}

export type TerminalPaneInputController = TerminalPaneContextController &
  ReturnType<typeof useTerminalPaneInputActions>
