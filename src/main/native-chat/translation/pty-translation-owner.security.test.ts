import { expect, it } from 'vitest'
import type { AgentStatusIpcPayload } from '../../../shared/agent-status/contracts/agent-status-ipc-payload'
import type { PaneAgentIdentity } from '../../agent-hooks/server/pane-agent-identity'
import { assertPtyTranslationOwner, resolvePtyTranslationOwner } from './pty-translation-owner'

type Runtime = Parameters<typeof resolvePtyTranslationOwner>[0]

it('fences reviewed writes against process, provider session, workspace and execution-owner changes', () => {
  let row: AgentStatusIpcPayload = {
    paneKey: 'pane',
    agentType: 'codex',
    state: 'waiting',
    prompt: '',
    receivedAt: 1,
    stateStartedAt: 1,
    connectionId: null,
    providerSession: { key: 'session_id', id: 'session', transcriptPath: '/provider/transcript' }
  }
  let incarnation = 'process-1'
  let workspaceId = 'folder-workspace'
  let route: ReturnType<Runtime['getStructuredAgentCliSourceRoute']> = 'native-local'
  let executionHost: PaneAgentIdentity['executionHost'] = 'pane-owned'
  const runtime = {
    resolveTerminalPane: () => ({
      handle: 'terminal',
      tabId: 'tab',
      paneRuntimeId: 1,
      leafId: 'leaf',
      ptyId: 'pty',
      connected: true,
      worktreeId: workspaceId
    }),
    getStructuredAgentCliSourceRoute: () => route,
    getTerminalProcessIncarnation: () => incarnation,
    getAgentStatusRowsForPane: () => [row],
    readPaneAgentIdentity: () => ({ status: row, ended: false, executionHost })
  } satisfies Runtime
  const input = { paneKey: 'pane', agent: 'codex', ptyId: 'pty' }
  const owner = {
    ...resolvePtyTranslationOwner(runtime, input),
    scope: 'profile-host-file-session'
  }
  expect(() => assertPtyTranslationOwner(runtime, owner, 'pty')).not.toThrow()
  incarnation = 'process-2'
  expect(() => assertPtyTranslationOwner(runtime, owner)).toThrow('execution owner')
  incarnation = 'process-1'
  row = {
    ...row,
    providerSession: {
      key: 'session_id',
      id: 'another-session',
      transcriptPath: '/provider/transcript'
    }
  }
  expect(() => assertPtyTranslationOwner(runtime, owner)).toThrow('execution owner')
  row = {
    ...row,
    providerSession: { key: 'session_id', id: 'session', transcriptPath: '/provider/transcript' }
  }
  workspaceId = 'another-folder'
  expect(() => assertPtyTranslationOwner(runtime, owner)).toThrow('execution owner')
  workspaceId = 'folder-workspace'
  expect(() => assertPtyTranslationOwner(runtime, owner, 'recycled-pty')).toThrow('execution owner')
  route = 'unsupported'
  expect(() => resolvePtyTranslationOwner(runtime, input)).toThrow('execution owner')
  route = 'native-local'
  executionHost = 'shared'
  expect(() => resolvePtyTranslationOwner(runtime, input)).toThrow('execution owner')
  executionHost = undefined
  expect(() => resolvePtyTranslationOwner(runtime, input)).toThrow('execution owner')
  executionHost = 'pane-owned'
  row = { ...row, restoredUnconfirmed: true }
  expect(() => resolvePtyTranslationOwner(runtime, input)).toThrow('execution owner')
})
