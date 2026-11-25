import { useEffect } from 'react'
import { stripSshReconnectOwnedErrorLines } from './terminal-error-display'
import { mapPaneTerminalErrors } from './terminal-error-accumulation'
import type { TerminalPaneInputController } from '../controller/use-terminal-pane-input-actions'

export function useSshReconnectErrorOwnership({
  setTerminalError,
  setTerminalErrorsByPaneId,
  sshReconnectOwnsTerminalErrors
}: Pick<
  TerminalPaneInputController,
  'setTerminalError' | 'setTerminalErrorsByPaneId' | 'sshReconnectOwnsTerminalErrors'
>) {
  // SSH reconnect owns its errors even while hidden; clear only those lines after recovery.
  useEffect(() => {
    if (!sshReconnectOwnsTerminalErrors) {
      return
    }
    setTerminalError((current) =>
      current === null ? null : stripSshReconnectOwnedErrorLines(current)
    )
    setTerminalErrorsByPaneId((current) =>
      mapPaneTerminalErrors(current, stripSshReconnectOwnedErrorLines)
    )
  }, [sshReconnectOwnsTerminalErrors, setTerminalError, setTerminalErrorsByPaneId])
}
