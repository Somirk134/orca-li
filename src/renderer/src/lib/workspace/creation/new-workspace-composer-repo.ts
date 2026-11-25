import { isRuntimeOwnedSshTargetId } from '../../../../../shared/execution-host/execution-host'
import { getProjectIdentityKey } from '../../../../../shared/project/host-setup/project-host-setup-projection'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { isRepoHidden } from '../../../../../shared/project/catalog/hidden-projects'

/** Map hidden transport repos to their visible project sibling so composer selection cannot fall back to another project. */
export function resolveComposerActiveRepoId(
  repos: readonly Repo[],
  eligibleRepos: readonly Repo[],
  activeRepoId: string | null | undefined
): string | null {
  if (!activeRepoId) {
    return activeRepoId ?? null
  }
  const activeRepo = repos.find((repo) => repo.id === activeRepoId)
  if (!activeRepo || !isRuntimeOwnedSshTargetId(activeRepo.connectionId)) {
    return activeRepoId
  }
  const projectKey = getProjectIdentityKey(activeRepo)
  const sibling = eligibleRepos.find(
    (repo) =>
      getProjectIdentityKey(repo) === projectKey && !isRuntimeOwnedSshTargetId(repo.connectionId)
  )
  return sibling?.id ?? activeRepoId
}

/** The active workspace seeds the default, unless its project is loaded and every copy is hidden; while repos load, it still seeds. */
export function resolveComposerSeedRepoId(
  repos: readonly Repo[],
  eligibleRepos: readonly Repo[],
  activeRepoId: string | null | undefined
): string | null {
  const everyLoadedCopyHidden = (id: string | null | undefined): boolean => {
    const rows = repos.filter((repo) => repo.id === id)
    return rows.length > 0 && rows.every(isRepoHidden)
  }
  if (everyLoadedCopyHidden(activeRepoId)) {
    return null
  }
  // Hidden transport repos need a listed sibling checkout.
  const seed = resolveComposerActiveRepoId(
    repos,
    eligibleRepos.filter((repo) => !isRepoHidden(repo)),
    activeRepoId
  )
  return everyLoadedCopyHidden(seed) ? null : seed
}
