import type { PersistedTrustedOrcaHooks } from '../../../../../shared/workspace-setup/orca-yaml-hook-types'
import type { FeatureInteractionId } from '../../../../../shared/feature-education/interactions/feature-interaction-catalog'
import type { FeatureInteractionState } from '../../../../../shared/feature-education/interactions/feature-interactions'
import type { OrcaHookTrustKind } from '../../../../../shared/workspace-setup/hooks/orca-hook-trust-entries'
import type { SettingsNavigationTarget } from '../../../components/settings/navigation/settings-navigation-types'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { WslMovedProject } from '../../../../../shared/wsl-move/wsl-moved-project'

export type UISliceContextual = {
  openSettingsPage: () => void
  closeSettingsPage: () => void
  settingsNavigationTarget: SettingsNavigationTarget | null
  openSettingsTarget: (target: NonNullable<UISliceContextual['settingsNavigationTarget']>) => void
  clearSettingsTarget: () => void
  /** Entry keys retain last-pick order so regrouping resolves aliases. Renderer-only; never persisted. */
  settingsProjectHostSelection: Record<string, ExecutionHostId>
  settingsProjectSetupSelection: Record<string, string>
  setSettingsProjectHostSelection: (
    selectionKey: string,
    hostId: ExecutionHostId,
    setupId?: string
  ) => void
  /** One-shot nested Settings accordion deep link; Appearance clears it on consumption. */
  appearanceAccordionDeepLink: 'interface' | 'terminal' | 'window' | null
  setAppearanceAccordionDeepLink: (
    section: NonNullable<UISliceContextual['appearanceAccordionDeepLink']>
  ) => void
  clearAppearanceAccordionDeepLink: () => void
  activeModal:
    | 'none'
    | 'create-worktree'
    | 'edit-meta'
    | 'delete-worktree'
    | 'preserved-branch-review'
    | 'forget-ssh-workspace'
    | 'confirm-add-project-from-folder'
    | 'confirm-non-git-folder'
    | 'confirm-remove-folder'
    | 'confirm-sleep-twin'
    | 'add-repo'
    | 'quick-open'
    | 'worktree-palette'
    | 'workspace-cleanup'
    | 'project-added'
    | 'worktree-visibility'
    | 'setup-guide'
    | 'new-workspace-composer'
    | 'confirm-orca-yaml-hooks'
    | 'diagram-viewer'
    | 'agent-session-history'
    | 'chat-account-usage'
    | 'node-dist-mirror'
    | 'agent-cli-update-failed'
  modalData: Record<string, unknown>
  openModal: (modal: UISliceContextual['activeModal'], data?: Record<string, unknown>) => void
  closeModal: () => void
  featureInteractions: FeatureInteractionState
  /** Whether the profile had opened the workspace board before this launch; null until persisted UI loads. */
  workspaceBoardUsedBeforeLaunch: boolean | null
  recordFeatureInteraction: (id: FeatureInteractionId) => Promise<void>
  trustedOrcaHooks: PersistedTrustedOrcaHooks
  markOrcaHookScriptConfirmed: (
    repoId: string,
    kind: OrcaHookTrustKind,
    contentHash: string
  ) => void
  markOrcaHookRepoAlwaysTrusted: (repoId: string) => void
  clearOrcaHookTrustForRepo: (repoId: string) => void
  setupScriptPromptDismissedRepoIds: readonly string[]
  dismissSetupScriptPrompt: (repoHostIdentity: string) => void
  setupGuideSidebarDismissed: boolean
  setSetupGuideSidebarDismissed: (dismissed: boolean) => void
  setupGuideBrowserMilestoneMigrated: boolean
  setupGuideBrowserMilestoneLegacyComplete: boolean
  markSetupGuideBrowserMilestoneMigrated: (legacyComplete: boolean) => void
  browserImportHintHidden: boolean
  setBrowserImportHintHidden: (hidden: boolean) => void
  usageEmptyStateDismissed: boolean
  dismissUsageEmptyState: () => void
  codexTerminalServerIsolationNoticeSeen: boolean
  markCodexTerminalServerIsolationNoticeSeen: () => void
  codexSharedSettingsNoticeSeen: boolean
  markCodexSharedSettingsNoticeSeen: () => void
  /** Open intro note's switch position; 'new' previews the new cards without saving. Not persisted. */
  /** One-shot pointer at the options button after someone keeps the new cards. Not persisted. */
  claudeDiffPanelNoticeSeen: boolean
  markClaudeDiffPanelNoticeSeen: () => void
  wslMovedSectionCollapsed: boolean
  setWslMovedSectionCollapsed: (collapsed: boolean) => void
  /** `wslMovedProjectKey`s of moved-project entries hidden from the sidebar. */
  hiddenWslMovedProjectKeys: readonly string[]
  hideWslMovedProject: (project: Pick<WslMovedProject, 'kind' | 'id' | 'distro'>) => void
  /** Drops hidden keys of projects no longer moved, so a later move lists again. */
  retainHiddenWslMovedProjects: (projects: readonly WslMovedProject[]) => void
}
