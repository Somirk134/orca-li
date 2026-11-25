import type { RuntimeWorktreeTerminalSleepResult } from '../../../../shared/terminal/runtime/runtime-terminal-contracts'
import type { SleepingAgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-resume'
import { toRuntimeExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type {
  WorkspaceSleepNotice,
  WorkspaceSleepOutcome,
  WorkspaceSleepRequest
} from '../../../../shared/workspace/lifecycle/workspace-sleep'
import { getStructuredAgentSessionHost } from '../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { RemoteWorkspaceCall } from './remote-workspace-terminal-sleep'
import {
  sleepWorkspaces,
  type WorkspaceSleepDeps,
  type WorkspaceSleepQueue
} from './workspace-sleep-execution'
import type { WorkspaceChatStopAdmission } from '../../../native-chat/agent-session-wire/termination/structured-agent-session-workspace-sleep'
import type { WorkspaceSleepPlatform } from './workspace-sleep-platform'
import type { LaunchHostRepo } from '../catalog/worktree-launch-host-repo'
import type { WorkspaceLifecycleQueue } from '../lifecycle/workspace-lifecycle-queue'
import { WORKSPACE_DELETED_ERROR } from '../lifecycle/workspace-lifecycle-command'
import type { RestoredPane, StartedPty } from '../../terminal/recovery/restored-pane-start'
import {
  observeTerminals,
  queueTerminalWorkspaceCommand,
  runWorkspaceLifecycleCommand,
  workspaceLifecycleKey
} from '../lifecycle/workspace-lifecycle-commands'

export type WorkspaceSleepRuntime = {
  readonly workspaceLifecycle: WorkspaceLifecycleQueue | null
  readonly workspaceSleepPlatform: WorkspaceSleepPlatform | null
  listRepos: () => readonly LaunchHostRepo[]
  showManagedWorktree: (
    selector: string
  ) => Promise<{ id: string; repoId: string; hostId?: string | null }>
  listTerminals: (
    selector: string,
    limit: number,
    opts: { requireFreshPtyLiveness?: boolean }
  ) => Promise<unknown>
  sleepTerminalsForWorktree: (selector: string) => Promise<RuntimeWorktreeTerminalSleepResult>
  ensureStructuredAgentSessionHost: () => Promise<void>
  notifyWorkspaceSleep: (notice: WorkspaceSleepNotice) => void
  wakeRecordsForWorktree: (worktreeId: string) => SleepingAgentSessionRecord[]
  resumeSleptWorkspaceAgents: (worktreeId: string) => Promise<void>
  ensureRestoredPaneStarted: (
    pane: RestoredPane,
    trigger?: { automatic?: boolean }
  ) => Promise<StartedPty | null>
  /** The window's wake of its own completed-agent hibernation, which main does not hold. */
  wakeWindowHibernatedAgents: (worktreeId: string) => void
}

/** The paired server's answer, as a call that throws its refusal with the code kept. */
function environmentCall(platform: WorkspaceSleepPlatform | null, environmentId: string) {
  const call: RemoteWorkspaceCall = async (method, params, timeoutMs) => {
    if (!platform) {
      throw Object.assign(new Error('This host has no paired servers.'), {
        code: 'runtime_environment_unavailable'
      })
    }
    const response = await platform.callEnvironment(environmentId, method, params, timeoutMs)
    if (response.ok) {
      return response.result
    }
    // The code survives, so an older server's method_not_found takes the legacy sleep.
    throw Object.assign(new Error(response.error.message), { code: response.error.code })
  }
  return call
}

/** A sleep that kept the workspace open or left a chat unconfirmed. */
function needsWindowToast(outcome: WorkspaceSleepOutcome): boolean {
  // A delete that cancelled the sleep removed the workspace; nothing was kept open.
  return (
    (outcome.failure !== undefined && outcome.failure !== WORKSPACE_DELETED_ERROR) ||
    outcome.chatFailed
  )
}

export class WorkspaceSleepCoordinator {
  constructor(private readonly runtime: WorkspaceSleepRuntime) {}

  sleep(request: WorkspaceSleepRequest, admit?: WorkspaceChatStopAdmission) {
    return sleepWorkspaces(this.deps(), this.queue(), request, admit)
  }

  /** A phone is answered on acceptance: it ignores the result and chat stops can outlast its request timeout. */
  async sleepOwnWorktree(
    worktreeId: string,
    opts: { replyOnAcceptance?: boolean; markChatsAsleep?: boolean }
  ): Promise<{ worktreeId: string } & Partial<WorkspaceSleepOutcome>> {
    const self = { kind: 'self' } as const
    const sleeping = this.sleep({
      targets: [{ worktreeId, terminalHost: self, chatHosts: [self] }],
      markChatsAsleep: opts.markChatsAsleep !== false
    }).then((outcomes) => {
      // The phone cannot report sleep failures, so notify the desktop.
      for (const outcome of outcomes.filter(needsWindowToast)) {
        this.runtime.notifyWorkspaceSleep({ worktreeId, phase: 'failed', outcome })
      }
      return outcomes
    })
    if (opts.replyOnAcceptance) {
      void sleeping.catch((error: unknown) =>
        console.error('[workspace-sleep] sleep failed', { worktreeId, error })
      )
      return { worktreeId }
    }
    const [slept] = await sleeping
    // An unproven stop is never reported as asleep.
    if (slept?.failure) {
      throw new Error(slept.failure)
    }
    return slept ?? { worktreeId }
  }

  /** Queue wake behind sleep and await agent starts so later sleep/delete cannot overtake it. */
  wake(worktreeId: string): Promise<void> {
    return queueTerminalWorkspaceCommand(this.runtime, `id:${worktreeId}`, {
      kind: 'wake',
      run: async () => {
        await this.runtime.resumeSleptWorkspaceAgents(worktreeId)
        this.runtime.wakeWindowHibernatedAgents(worktreeId)
      }
    })
  }

  /** A slept pane was opened: main resumes it, queued like any wake, and the opener attaches. */
  resumePane(pane: RestoredPane, automatic = false): Promise<boolean> {
    return queueTerminalWorkspaceCommand(this.runtime, `id:${pane.worktreeId}`, {
      kind: 'wake',
      run: async () => (await this.runtime.ensureRestoredPaneStarted(pane, { automatic })) !== null
    })
  }

  private deps(): WorkspaceSleepDeps {
    const { runtime } = this
    const platform = runtime.workspaceSleepPlatform
    return {
      notify: (notice) => runtime.notifyWorkspaceSleep(notice),
      sleepOwnTerminals: (worktreeId) => runtime.sleepTerminalsForWorktree(`id:${worktreeId}`),
      callEnvironment: (environmentId) => environmentCall(platform, environmentId),
      stopOwnChats: async (worktreeId, markAsleep, admit) => {
        await runtime.ensureStructuredAgentSessionHost()
        const host = getStructuredAgentSessionHost()
        if (!host) {
          throw new Error('structured_agent_session_host_unavailable')
        }
        return host.sleepWorkspace(worktreeId, markAsleep, admit)
      },
      ownRecords: (worktreeId) => runtime.wakeRecordsForWorktree(worktreeId)
    }
  }

  private queue(): WorkspaceSleepQueue {
    const { runtime } = this
    const environmentKey = (environmentId: string, worktreeId: string): string =>
      workspaceLifecycleKey(toRuntimeExecutionHostId(environmentId), worktreeId)
    return {
      submit: (target, command) => {
        const host = target.terminalHost
        const selector = `id:${target.worktreeId}`
        if (host.kind === 'environment') {
          const call = environmentCall(runtime.workspaceSleepPlatform, host.environmentId)
          const key = environmentKey(host.environmentId, target.worktreeId)
          return runWorkspaceLifecycleCommand(runtime.workspaceLifecycle, key, {
            ...command,
            // Any answer from the server, even a refusal, is the server answering.
            observe: async () => {
              try {
                await call('terminal.list', { worktree: selector, limit: 1 }, 15_000)
              } catch (error) {
                if (!(error instanceof Error && 'code' in error)) {
                  throw error
                }
              }
            }
          })
        }
        return queueTerminalWorkspaceCommand(runtime, selector, {
          ...command,
          observe: observeTerminals(runtime, selector)
        })
      }
    }
  }
}
