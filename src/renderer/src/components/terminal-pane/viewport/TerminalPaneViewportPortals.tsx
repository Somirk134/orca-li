import { createPortal } from 'react-dom'
import { HeldPaneRemoteViewportChip } from './RemoteViewportHeldChip'
import { getFitOverrideForPty } from '../../../lib/pane-manager/terminal-fit/terminal-fit-overrides'
import type { TerminalPaneController } from '../controller/use-terminal-pane-controller'

export function TerminalPaneViewportPortals({
  controller
}: {
  controller: TerminalPaneController
}): React.JSX.Element {
  const {
    activePane,
    chatLeafId,
    effectiveChatViewMode,
    managedPanes,
    paneTransportsRef,
    searchOpen
  } = controller
  return (
    <>
      {managedPanes.map((pane) => {
        const ptyId = pane.container.dataset.ptyId
        if (!ptyId) {
          return null
        }
        const fitOverride = getFitOverrideForPty(ptyId)
        const paneSurface =
          effectiveChatViewMode && pane.leafId === chatLeafId ? 'chat' : 'terminal'
        if (
          !fitOverride ||
          paneSurface !== 'terminal' ||
          (searchOpen && activePane?.id === pane.id)
        ) {
          return null
        }
        return createPortal(
          <HeldPaneRemoteViewportChip
            key={`remote-viewport-held-${pane.id}-${ptyId}`}
            pane={pane}
            ownerGrid={fitOverride}
            onFitHere={(grid) => {
              paneTransportsRef.current.get(pane.id)?.claimViewport?.(grid.cols, grid.rows)
              pane.terminal.focus()
            }}
          />,
          pane.container,
          `remote-viewport-held-${pane.id}`
        )
      })}
    </>
  )
}
