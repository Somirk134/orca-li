import { useAppStore } from '@/store/index'
import { Suspense } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import type { ActiveRightSidebarTab } from '../../../../shared/ui-chrome/ui-chrome-types'

const FileExplorer = lazy(() => import('./file-explorer/panel/FileExplorer'))
const FolderWorkspaceSourceControl = lazy(
  () => import('./folder-workspaces/FolderWorkspaceSourceControlPanel')
)
const SourceControl = lazy(() => import('./source-control/panel/SourceControl'))
const ChecksPanel = lazy(() => import('./checks-panel/ChecksPanel'))
const PortsPanel = lazy(() => import('./ports/PortsPanel'))
const AiVaultSidebarPanel = lazy(() => import('./ai-vault/panel/AiVaultSidebarPanel'))
const FolderWorkspaceWorktreesPanel = lazy(
  () => import('./folder-workspaces/FolderWorkspaceWorktreesPanel')
)
const FolderWorkspacePrChecksPanel = lazy(
  () => import('./hosted-review/folder-checks/FolderWorkspacePrChecksPanel')
)
const ChatWorkersActivity = lazy(() => import('../orchestration/activity/ChatWorkersActivity'))

type RightSidebarPanelContentProps = {
  effectiveTab: ActiveRightSidebarTab
  rightSidebarOpen: boolean
  focusVaultSearch: boolean
  onVaultSearchFocusHandled: () => void
}

export function RightSidebarPanelContent({
  effectiveTab,
  rightSidebarOpen,
  focusVaultSearch,
  onVaultSearchFocusHandled
}: RightSidebarPanelContentProps): React.JSX.Element {
  const isFolderWorkspace = useAppStore(
    (state) => state.activeWorkspaceKey?.startsWith('folder:') ?? false
  )
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-right-sidebar-panel="">
      <Suspense fallback={null}>
        {effectiveTab === 'explorer' && <FileExplorer />}
        {effectiveTab === 'source-control' &&
          (isFolderWorkspace ? (
            rightSidebarOpen && <FolderWorkspaceSourceControl />
          ) : (
            <SourceControl />
          ))}
        {effectiveTab === 'checks' && <ChecksPanel />}
        {/* SSH forwarding needs raw ports.detect data absent from the workspace-scoped status popover. */}
        {effectiveTab === 'ports' && (
          <PortsPanel isVisible={rightSidebarOpen && effectiveTab === 'ports'} />
        )}
        {effectiveTab === 'vault' && (
          <AiVaultSidebarPanel
            focusSearch={focusVaultSearch}
            onFocusSearchHandled={onVaultSearchFocusHandled}
          />
        )}
        {effectiveTab === 'workspaces' && <FolderWorkspaceWorktreesPanel />}
        {effectiveTab === 'pr-checks' && (
          <FolderWorkspacePrChecksPanel
            isVisible={rightSidebarOpen && effectiveTab === 'pr-checks'}
          />
        )}
        {effectiveTab === 'chat-workers' && <ChatWorkersActivity />}
      </Suspense>
    </div>
  )
}
