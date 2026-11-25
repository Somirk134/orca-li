import type {
  ImportedWorktreesCardCandidate,
  NewExternalWorktreesInboxCandidate
} from './row-types'

/** The desktop window's transient reveals and cards. */
export type SidebarFeedWindowExtras = {
  forcedVisibleWorktreeIds?: readonly string[]
  importedWorktreesByRepo?: ReadonlyMap<string, ImportedWorktreesCardCandidate>
  newExternalWorktreesInboxByRepo?: ReadonlyMap<string, NewExternalWorktreesInboxCandidate>
}
