import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import type { NativeChatPtyTranslationPrepare } from '../../../shared/native-chat/translation/native-chat-pty-translation'
import type { PtyTranslationOwner } from './pty-translation-evidence'

export const PTY_TRANSLATION_OWNER_ERROR =
  'The execution owner or provider session cannot be verified. Your draft has been kept.'

export function resolvePtyTranslationOwner(
  runtime: Pick<
    OrcaRuntimeService,
    | 'resolveTerminalPane'
    | 'getStructuredAgentCliSourceRoute'
    | 'getTerminalProcessIncarnation'
    | 'getAgentStatusRowsForPane'
    | 'readPaneAgentIdentity'
  >,
  input: Pick<NativeChatPtyTranslationPrepare, 'paneKey' | 'agent' | 'ptyId' | 'terminal'>
): Omit<PtyTranslationOwner, 'scope' | 'transcriptPath'> & { transcriptPath: string } {
  const pane = runtime.resolveTerminalPane(input.paneKey)
  if (
    !pane.connected ||
    !pane.ptyId ||
    !pane.worktreeId ||
    (input.ptyId !== undefined && input.ptyId !== pane.ptyId) ||
    (input.terminal !== undefined && input.terminal !== pane.handle) ||
    runtime.getStructuredAgentCliSourceRoute({
      workspaceId: pane.worktreeId,
      paneKey: input.paneKey
    }) !== 'native-local'
  ) {
    throw new Error(PTY_TRANSLATION_OWNER_ERROR)
  }
  const incarnation = runtime.getTerminalProcessIncarnation(pane.handle)
  const rows = runtime
    .getAgentStatusRowsForPane(input.paneKey)
    .filter(
      (row) =>
        row.agentType === input.agent &&
        row.providerSession?.id &&
        row.providerSession.transcriptPath &&
        !row.structuredHost &&
        !row.providerSessionOnly &&
        !row.restoredUnconfirmed &&
        !row.paneSleep &&
        row.executionHost !== 'shared' &&
        !row.connectionId &&
        (!row.terminalHandle || row.terminalHandle === pane.handle)
    )
  const row = rows.length === 1 ? rows[0] : undefined
  const identity = row ? runtime.readPaneAgentIdentity(input.paneKey, undefined, row) : null
  if (
    !incarnation ||
    !identity ||
    identity.ended ||
    identity.executionHost !== 'pane-owned' ||
    identity.status.providerSession?.id !== row?.providerSession?.id ||
    !row?.providerSession?.transcriptPath
  ) {
    throw new Error(PTY_TRANSLATION_OWNER_ERROR)
  }
  return {
    agent: input.agent,
    sessionId: row.providerSession.id,
    transcriptPath: row.providerSession.transcriptPath,
    paneKey: input.paneKey,
    workspaceId: pane.worktreeId,
    terminal: pane.handle,
    ptyId: pane.ptyId,
    incarnation
  }
}

export function assertPtyTranslationOwner(
  runtime: Parameters<typeof resolvePtyTranslationOwner>[0],
  expected: PtyTranslationOwner,
  ptyId?: string
): void {
  const current = resolvePtyTranslationOwner(runtime, expected)
  if (
    (ptyId !== undefined && ptyId !== expected.ptyId) ||
    current.incarnation !== expected.incarnation ||
    current.sessionId !== expected.sessionId ||
    current.terminal !== expected.terminal ||
    current.workspaceId !== expected.workspaceId ||
    current.transcriptPath !== expected.transcriptPath
  ) {
    throw new Error(PTY_TRANSLATION_OWNER_ERROR)
  }
}
