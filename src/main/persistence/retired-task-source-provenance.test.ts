import { describe, expect, it } from 'vitest'
import { getDefaultPersistedState } from '../../shared/orca-profiles/constants'
import type { LegacyLinearTaskSourceContext } from '../../shared/work-items/task-source-context'
import { StoredTaskSourceContextSchema } from '../../shared/work-items/task-source-context-schema'
import { isTaskProvider } from '../../shared/work-items/task-providers'
import { getWorkspaceAttachments } from '../../shared/workspace-attachments/workspace-attachments'
import { UiUpdate } from '../../shared/rpc-contract/client-ui/client-ui-params'
import { TaskResumeState } from '../../shared/rpc-contract/client-ui/task-resume-state-params'
import { AutomationCreate } from '../../shared/rpc-contract/automations/automation-params'
import { WorktreeSet } from '../../shared/rpc-contract/workspaces/worktree-params'
import { FolderWorkspaceUpdate } from '../../shared/rpc-contract/workspaces/folder-workspace-params'
import { mergeWorktreeMetaForWrite } from './loading-store/worktree-metadata/worktree-meta-write-normalization'
import { normalizeWorktreeLinkedItemMetadata } from './tracking-repos/worktree-metadata-normalization'

const SOURCE: LegacyLinearTaskSourceContext = {
  kind: 'task-source',
  provider: 'linear',
  projectId: 'project',
  hostId: 'ssh:host',
  projectHostSetupId: 'setup',
  repoId: 'repo',
  accountLabel: 'Historical account',
  providerIdentity: {
    provider: 'linear',
    workspaceId: 'workspace',
    workspaceName: 'Workspace',
    teamId: 'team',
    teamKey: 'TEAM'
  }
}

const ITEM = {
  provider: 'linear',
  type: 'issue',
  number: 0,
  title: 'Saved issue',
  linearIdentifier: 'TEAM-123',
  url: 'https://linear.app/workspace/issue/TEAM-123'
} as const

describe('retired task source persistence', () => {
  it('preserves historical provenance through profile normalization and unrelated metadata saves', () => {
    const state = getDefaultPersistedState('/home/test')
    const saved = {
      ...mergeWorktreeMetaForWrite(undefined, { hostId: 'ssh:host', instanceId: 'instance' }),
      linkedWorkItem: ITEM,
      linkedTaskSourceContext: SOURCE,
      linkedItems: [{ ...ITEM, taskSourceContext: SOURCE }]
    }
    state.worktreeMeta['repo::/workspace'] = structuredClone(saved)
    state.worktreeMetaByIdentity = { instance: structuredClone(saved) }

    normalizeWorktreeLinkedItemMetadata(state)
    const updated = mergeWorktreeMetaForWrite(state.worktreeMeta['repo::/workspace'], {
      comment: 'Updated note'
    })
    const reloaded = JSON.parse(JSON.stringify(updated))

    expect(state.worktreeMetaByIdentity.instance.linkedTaskSourceContext).toEqual(SOURCE)
    expect(reloaded.linkedTaskSourceContext).toEqual(SOURCE)
    expect(getWorkspaceAttachments(reloaded)[0].taskSourceContext).toEqual(SOURCE)
    expect(reloaded.comment).toBe('Updated note')
    expect(
      WorktreeSet.parse({
        worktree: 'repo::/workspace',
        linkedWorkItem: ITEM,
        linkedTaskSourceContext: SOURCE
      }).linkedTaskSourceContext
    ).toEqual(SOURCE)
    expect(
      FolderWorkspaceUpdate.parse({
        folderWorkspaceId: 'folder',
        updates: { linkedTask: ITEM, linkedTaskSourceContext: SOURCE }
      }).updates.linkedTaskSourceContext
    ).toEqual(SOURCE)
  })

  it('round-trips moved automation provenance without admitting a live retired provider', () => {
    const moved = AutomationCreate.parse({
      name: 'Moved automation',
      prompt: 'Continue work',
      agentId: 'codex',
      rrule: 'FREQ=DAILY',
      dtstart: 1,
      sourceContext: JSON.parse(JSON.stringify(SOURCE))
    })

    expect(moved.sourceContext).toEqual(SOURCE)
    expect(isTaskProvider('linear')).toBe(false)
    expect(
      StoredTaskSourceContextSchema.safeParse({ ...SOURCE, hostId: 'untrusted-host' }).success
    ).toBe(false)
    expect(
      StoredTaskSourceContextSchema.safeParse({
        ...SOURCE,
        providerIdentity: { provider: 'github', owner: 'owner', repo: 'repo' }
      }).success
    ).toBe(false)
  })

  it('keeps valid task resume state from older peers while rejecting unrecognized keys', () => {
    const resumed = UiUpdate.parse({
      taskResumeState: {
        githubMode: 'project',
        githubItemsPreset: 'assigned',
        githubItemsQuery: 'is:open',
        githubProjectHiddenFieldIdsByView: { view: ['field'] },
        linearMode: 'issues',
        linearPreset: 'assigned',
        linearQuery: 'old query',
        linearContext: { kind: 'project', id: 'project', workspaceId: 'workspace' }
      }
    })

    expect(resumed.taskResumeState).toEqual({
      githubMode: 'project',
      githubItemsPreset: 'assigned',
      githubItemsQuery: 'is:open',
      githubProjectHiddenFieldIdsByView: { view: ['field'] }
    })
    expect(TaskResumeState.safeParse({ githubMode: 'project', futureField: true }).success).toBe(
      false
    )
    expect(TaskResumeState.safeParse({ githubMode: 'invalid', linearQuery: 'old' }).success).toBe(
      false
    )
  })
})
