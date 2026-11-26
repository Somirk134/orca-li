import { githubRepoIdentityKey } from '../github/repositories/repository-identity-key'
import type { TaskProvider } from './task-providers'
import type { ProjectProviderIdentity } from '../project/project-types'

export type GitHubTaskProviderIdentity = ProjectProviderIdentity & {
  provider: 'github'
}

export type TaskProviderIdentity = GitHubTaskProviderIdentity

export type LegacyLinearTaskProviderIdentity = {
  provider: 'linear'
  workspaceId?: string | null
  workspaceName?: string | null
  teamId?: string | null
  teamKey?: string | null
}

export type StoredTaskProviderIdentity = TaskProviderIdentity | LegacyLinearTaskProviderIdentity

export function normalizeTaskProviderIdentity(
  provider: TaskProvider,
  identity: unknown
): TaskProviderIdentity | null {
  if (!identity || typeof identity !== 'object') {
    return null
  }
  const raw = identity as Record<string, unknown>
  if (raw.provider !== provider) {
    return null
  }
  switch (provider) {
    case 'github': {
      const owner = normalizeNonEmptyString(raw.owner)
      const repo = normalizeNonEmptyString(raw.repo)
      if (!owner || !repo) {
        return null
      }
      const host = normalizeNonEmptyString(raw.host)
      return { provider, owner, repo, ...(host ? { host } : {}) }
    }
  }
}

export function normalizeStoredTaskProviderIdentity(
  provider: TaskProvider | 'linear',
  identity: unknown
): StoredTaskProviderIdentity | null {
  if (provider !== 'linear') {
    return normalizeTaskProviderIdentity(provider, identity)
  }
  if (!identity || typeof identity !== 'object') {
    return null
  }
  const raw = identity as Record<string, unknown>
  if (raw.provider !== provider) {
    return null
  }
  return {
    provider,
    workspaceId: normalizeNonEmptyString(raw.workspaceId),
    workspaceName: normalizeNonEmptyString(raw.workspaceName),
    teamId: normalizeNonEmptyString(raw.teamId),
    teamKey: normalizeNonEmptyString(raw.teamKey)
  }
}

export function isStoredTaskProviderIdentity(
  provider: TaskProvider | 'linear',
  identity: unknown
): boolean {
  if (identity === undefined || identity === null) {
    return true
  }
  if (typeof identity !== 'object') {
    return false
  }
  const raw = identity as Record<string, unknown>
  if (raw.provider !== provider) {
    return false
  }
  switch (provider) {
    case 'linear':
      return (
        isNullableOptionalString(raw.workspaceId) &&
        isNullableOptionalString(raw.workspaceName) &&
        isNullableOptionalString(raw.teamId) &&
        isNullableOptionalString(raw.teamKey)
      )
    case 'github':
      return (
        typeof raw.owner === 'string' &&
        raw.owner.trim().length > 0 &&
        typeof raw.repo === 'string' &&
        raw.repo.trim().length > 0 &&
        isNullableOptionalString(raw.host)
      )
  }
}

const TASK_PROVIDER_IDENTITY_FIELDS: Record<
  StoredTaskProviderIdentity['provider'],
  readonly string[]
> = {
  linear: ['workspaceId', 'workspaceName', 'teamId', 'teamKey'],
  github: ['owner', 'repo', 'host']
}

export function areTaskProviderIdentitiesEqual(
  a: StoredTaskProviderIdentity | null | undefined,
  b: StoredTaskProviderIdentity | null | undefined
): boolean {
  if (a === b) {
    return true
  }
  if (!a || !b) {
    return !a && !b
  }
  if (a.provider !== b.provider) {
    return false
  }
  const left = a as unknown as Record<string, unknown>
  const right = b as unknown as Record<string, unknown>
  return TASK_PROVIDER_IDENTITY_FIELDS[a.provider].every(
    (field) => (left[field] ?? null) === (right[field] ?? null)
  )
}

export function taskProviderIdentityCachePart(
  identity: StoredTaskProviderIdentity | null | undefined
): string {
  if (!identity) {
    return ''
  }
  switch (identity.provider) {
    case 'linear':
      return [identity.workspaceId, identity.teamId ?? identity.teamKey].filter(Boolean).join('/')
    case 'github':
      return githubRepoIdentityKey(identity)
  }
}

function normalizeNonEmptyString(value: unknown): string | null {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  return trimmed ? trimmed : null
}

function isNullableOptionalString(value: unknown): boolean {
  return value === undefined || value === null || typeof value === 'string'
}
