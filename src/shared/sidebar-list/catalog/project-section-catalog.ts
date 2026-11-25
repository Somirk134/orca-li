import type { ProjectGroup } from '../../project/groups/project-group-types'
import type { ProjectHostSetupProjection } from '../../project/host-setup/project-host-setup-projection'
import type {
  ProjectSectionProject,
  ProjectSectionSetup
} from '../sections/project-section-grouping'
import type { RepoIcon } from '../../repository/appearance/repo-icon'
import type { Repo } from '../../repository/repo-types'
import type { ProjectOrderBy } from '../../ui-chrome/ui-chrome-types'

/** A sidebar repo as Project sections read it; never its hooks, credentials or AI settings. */
export type ProjectSectionRepo = Pick<Repo, 'id' | 'displayName' | 'path' | 'badgeColor'> &
  Partial<
    Pick<
      Repo,
      | 'addedAt'
      | 'connectionId'
      | 'executionHostId'
      | 'projectGroupId'
      | 'projectGroupOrder'
      | 'hiddenAt'
    >
  > & { repoIcon?: RepoIcon }

export type ProjectSectionCatalog = {
  /** Every repo the sidebar holds, across hosts, in its header order. */
  repos: ProjectSectionRepo[]
  projects: ProjectSectionProject[]
  setups: ProjectSectionSetup[]
  projectOrderBy: ProjectOrderBy
  /** Every host's project groups, including their projects and folder workspaces. */
  projectGroups?: ProjectGroup[]
}

function sectionRepo(repo: Repo): ProjectSectionRepo {
  return {
    id: repo.id,
    displayName: repo.displayName,
    path: repo.path,
    badgeColor: repo.badgeColor,
    addedAt: repo.addedAt,
    ...(repo.connectionId !== undefined ? { connectionId: repo.connectionId } : {}),
    ...(repo.executionHostId ? { executionHostId: repo.executionHostId } : {}),
    ...(repo.projectGroupId ? { projectGroupId: repo.projectGroupId } : {}),
    ...(typeof repo.projectGroupOrder === 'number'
      ? { projectGroupOrder: repo.projectGroupOrder }
      : {}),
    // Why: a reader must drop a hidden project's header and rows, as the sidebar does.
    ...(typeof repo.hiddenAt === 'number' ? { hiddenAt: repo.hiddenAt } : {}),
    // Exclude uploaded data URLs: each repo icon can add hundreds of KB to every read.
    ...(repo.repoIcon && !(repo.repoIcon.type === 'image' && repo.repoIcon.src.startsWith('data:'))
      ? { repoIcon: repo.repoIcon }
      : {})
  }
}

/** The sidebar's repos, in its order, and the projection its project-header selector produced. */
export function buildProjectSectionCatalog(
  repos: readonly Repo[],
  projection: ProjectHostSetupProjection,
  projectOrderBy: ProjectOrderBy,
  projectGroups?: readonly ProjectGroup[]
): ProjectSectionCatalog {
  return {
    repos: repos.map(sectionRepo),
    projects: projection.projects.map(({ id, displayName }) => ({ id, displayName })),
    setups: projection.setups.map((setup) => ({
      id: setup.id,
      projectId: setup.projectId,
      hostId: setup.hostId,
      repoId: setup.repoId,
      path: setup.path,
      displayName: setup.displayName,
      setupMethod: setup.setupMethod,
      ...(setup.kind ? { kind: setup.kind } : {}),
      ...(setup.connectionId !== undefined ? { connectionId: setup.connectionId } : {}),
      ...(setup.executionHostId ? { executionHostId: setup.executionHostId } : {})
    })),
    projectOrderBy,
    // Catalogs omit executable hook commands.
    ...(projectGroups
      ? { projectGroups: projectGroups.map(({ hookSettings: _hooks, ...group }) => group) }
      : {})
  }
}
