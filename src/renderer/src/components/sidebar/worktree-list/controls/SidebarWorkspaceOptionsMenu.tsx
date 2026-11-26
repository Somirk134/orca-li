import React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { SidebarOptionsPopover } from './SidebarOptionsPopover'
import {
  useWorkspaceOptionsFilterBadge,
  WorkspaceOptionsMenuItems
} from './workspace-options-menu-items'

type SidebarWorkspaceOptionsMenuProps = {
  preserveWorkspaceBoardOpen?: boolean
  onMenuOpenChange?: (open: boolean) => void
}

const SidebarWorkspaceOptionsMenu = React.memo(function SidebarWorkspaceOptionsMenu({
  preserveWorkspaceBoardOpen = false,
  onMenuOpenChange
}: SidebarWorkspaceOptionsMenuProps) {
  const t = useTranslate()
  useUiLanguageRevision()
  const { hasAnyFilter, activeFilterCount } = useWorkspaceOptionsFilterBadge()

  return (
    <SidebarOptionsPopover
      ariaLabel={
        hasAnyFilter
          ? t(
              'auto.components.sidebar.SidebarWorkspaceOptionsMenu.optionsActiveFilters',
              'Workspace options ({{count}} filters active)',
              {
                count: activeFilterCount,
                defaultValue_one: 'Workspace options ({{count}} filter active)'
              }
            )
          : t('auto.components.sidebar.SidebarWorkspaceOptionsMenu.9919ae1082', 'Workspace options')
      }
      tooltip={
        hasAnyFilter
          ? t(
              'auto.components.sidebar.SidebarWorkspaceOptionsMenu.optionsFilterCount',
              'Workspace options ({{count}} filters)',
              {
                count: activeFilterCount,
                defaultValue_one: 'Workspace options ({{count}} filter)'
              }
            )
          : t('auto.components.sidebar.SidebarWorkspaceOptionsMenu.9919ae1082', 'Workspace options')
      }
      activeFilterCount={activeFilterCount}
      preserveWorkspaceBoardOpen={preserveWorkspaceBoardOpen}
      onMenuOpenChange={onMenuOpenChange}
    >
      <WorkspaceOptionsMenuItems preserveWorkspaceBoardOpen={preserveWorkspaceBoardOpen} />
    </SidebarOptionsPopover>
  )
})

export default SidebarWorkspaceOptionsMenu
