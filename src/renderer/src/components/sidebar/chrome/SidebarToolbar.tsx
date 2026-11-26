import React from 'react'
import { Kanban } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { ScrollToCurrentWorkspaceToolbarButton } from '../worktree-list/navigation/ScrollToCurrentWorkspaceToolbarButton'
import { SidebarSettingsHelpMenu } from './SidebarSettingsHelpMenu'
import { selectAppRailVisible } from '@/components/app-rail/app-rail-layout'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'

type SidebarToolbarProps = {
  workspaceBoardOpen: boolean
  workspaceBoardDragPreviewOpen?: boolean
  onWorkspaceBoardToggle: () => void
}

const SidebarToolbar = React.memo(function SidebarToolbar({
  workspaceBoardOpen,
  workspaceBoardDragPreviewOpen = false,
  onWorkspaceBoardToggle
}: SidebarToolbarProps) {
  const t = useTranslate()
  // Subscribe across this memo boundary so asynchronously applied locale changes relabel the toolbar and its children.
  useTranslation()
  // The rail owns Settings and Help when it is on.
  const appRailVisible = useAppStore(selectAppRailVisible)
  return (
    <div className="mt-auto shrink-0">
      <div className="flex items-center justify-between border-t border-worktree-sidebar-border px-2 py-1.5">
        <div className="flex min-w-0 items-center gap-1">
          {appRailVisible ? null : <SidebarSettingsHelpMenu />}
        </div>
        <div className="flex items-center gap-1">
          <ScrollToCurrentWorkspaceToolbarButton />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={
                  workspaceBoardOpen || workspaceBoardDragPreviewOpen ? 'secondary' : 'ghost'
                }
                size="icon-xs"
                type="button"
                aria-label={t(
                  'auto.components.sidebar.SidebarToolbar.49f62c5665',
                  'Workspace board'
                )}
                aria-pressed={workspaceBoardOpen}
                data-workspace-board-trigger=""
                data-workspace-board-preview={workspaceBoardDragPreviewOpen ? 'true' : undefined}
                onClick={onWorkspaceBoardToggle}
                className="text-muted-foreground"
              >
                <Kanban className="size-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {workspaceBoardOpen
                ? t('auto.components.sidebar.SidebarToolbar.a30e34eb5c', 'Close workspace board')
                : t('auto.components.sidebar.SidebarToolbar.49f62c5665', 'Workspace board')}
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
    </div>
  )
})

export default SidebarToolbar
