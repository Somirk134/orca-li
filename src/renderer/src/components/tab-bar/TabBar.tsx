import React, { useCallback, useMemo } from 'react'
import { useTabStripOverflowNavigation } from './strip/tab-strip-overflow-navigation'
import { useTabStripDragScrollHandlers } from './strip/tab-strip-drag-scroll'
import type { TabBarProps } from './tab-bar-props'
import type { TabBarItem } from './model/tab-bar-item-model'
import { useTabBarRuntimeModel } from './model/use-tab-bar-runtime-model'
import { useTabBarCreateMenuController } from './create-menu/use-tab-bar-create-menu-controller'
import { useTabBarItemProjection } from './model/use-tab-bar-item-projection'
import { renderTabBarSurface } from './strip/tab-bar-surface'
import { useTabBarItemActions } from './model/use-tab-bar-item-actions'
import { useActiveClientHostedBrowserRowId } from '@/runtime/browser/client-hosting/client-hosted-browser-row-state'
import { useEditorGroupFileDropOwner } from '../editor/file-drop/use-editor-group-file-drop-owner'
import { useTranslate } from '@/i18n/use-translate'
import { useTabStripScrollMemory } from './strip/tab-strip-scroll-memory'
import { useTabDragActive } from '../tab-group/drag/tab-drag-context'
import { useTabStripCondense } from './strip/use-tab-strip-condense'
import type { TabStripEntry } from './strip/TabStripOverflowChip'
import { useTerminalTabAttentionIds } from './terminal-tabs/use-terminal-tab-attention-ids'
import type { TerminalTab } from '../../../../shared/workspace-layout/terminal-tab-types'
import type { ClientHostedBrowserRow } from '../../../../shared/browser/client-hosting/client-hosted-browser-rows'
import { resolveRenderedTabStrip } from './strip/rendered-tab-strip'

const EMPTY_ROWS: readonly ClientHostedBrowserRow[] = []
const NO_TERMINAL_TABS: readonly TerminalTab[] = []
const NO_IDS: readonly string[] = []

function TabBarInner(props: TabBarProps): React.JSX.Element {
  const t = useTranslate()
  const {
    worktreeId,
    groupId,
    terminalOnly = false,
    onNewTerminalTab,
    onNewTerminalWithShell,
    onNewBrowserTab,
    onNewFileTab,
    onOpenFileTab,
    onPinFile
  } = props
  const runtime = useTabBarRuntimeModel({ worktreeId, groupId })
  const createMenu = useTabBarCreateMenuController({
    worktreeId,
    resolvedGroupId: runtime.resolvedGroupId,
    showAgentLaunchItems: props.showAgentLaunchItems,
    terminalOnly,
    managedBrowserCreationEnabled: runtime.managedBrowserCreationEnabled,
    showWindowsShellMenu: runtime.showWindowsShellMenu,
    projectRuntimeShellMenuMode: runtime.projectRuntimeShellMenuMode,
    defaultWindowsShell: runtime.defaultWindowsShell,
    defaultWindowsPowerShellImplementation: runtime.defaultWindowsPowerShellImplementation,
    agentDetectionTarget: runtime.agentDetectionTarget,
    windowsTerminalCapabilities: runtime.windowsTerminalCapabilities,
    onNewTerminalTab,
    onNewTerminalWithShell,
    onNewBrowserTab,
    onNewFileTab,
    onOpenFileTab
  })
  const projectedItems = useTabBarItemProjection({
    props,
    resolvedGroupId: runtime.resolvedGroupId,
    unifiedTabByVisibleId: runtime.unifiedTabByVisibleId,
    generatedTabTitlesEnabled: runtime.generatedTabTitlesEnabled,
    statusByRelativePath: runtime.statusByRelativePath
  })
  const itemProjection = projectedItems
  const orderedItems = projectedItems.orderedItems
  const stripSortableIds = projectedItems.sortableIds
  const togglePinned = (item: TabBarItem): void => {
    // pinTab/unpinTab mirror the change to the host for remote-server tabs.
    if (item.isPinned) {
      runtime.unpinTab(item.unifiedTabId)
      return
    }
    if (item.type === 'editor' && onPinFile) {
      onPinFile(item.data.id, item.unifiedTabId)
      return
    }
    runtime.pinTab(item.unifiedTabId)
  }
  const itemActions = useTabBarItemActions({
    props,
    togglePinned,
    toggleTabViewMode: runtime.toggleTabViewMode
  })
  // Read here, not just where the rows render: the real tabs have to know when a row took over.
  const activeClientHostedBrowserRowId = useActiveClientHostedBrowserRowId({
    worktreeId,
    groupId: runtime.resolvedGroupId,
    groupActiveTabId: props.groupActiveTabId ?? null
  })
  const clientHostedBrowserRows = props.clientHostedBrowserRows ?? EMPTY_ROWS
  const stripEntries = useMemo<TabStripEntry[]>(
    () => [
      ...orderedItems.map((item) => ({ id: item.id, kind: 'item' as const, item })),
      ...clientHostedBrowserRows.map((row) => ({
        id: row.browserPageId,
        kind: 'paired' as const,
        row
      }))
    ],
    [orderedItems, clientHostedBrowserRows]
  )
  const stripIds = useMemo(() => stripEntries.map((entry) => entry.id), [stripEntries])
  const slotIds = useMemo(
    () => [...stripSortableIds, ...(clientHostedBrowserRows ?? []).map((row) => row.browserPageId)],
    [clientHostedBrowserRows, stripSortableIds]
  )
  // Why memoized: the key spans every tab, and a windowed strip re-renders as it scrolls.
  const stripLayoutKey = useMemo(
    () =>
      [
        itemProjection.tabStripLayoutKey,
        ...(clientHostedBrowserRows ?? []).map((row) => row.browserPageId)
      ].join('|'),
    [clientHostedBrowserRows, itemProjection.tabStripLayoutKey]
  )
  const tabStripNavigation = useTabStripOverflowNavigation({
    activeVisibleTabId: itemProjection.activeVisibleTabId,
    activeDockSlotId: activeClientHostedBrowserRowId ?? itemProjection.activeVisibleTabId,
    layoutKey: stripLayoutKey,
    slotIds,
    worktreeId
  })
  useTabStripScrollMemory(
    groupId,
    worktreeId,
    tabStripNavigation.tabStripRef,
    itemProjection.activeVisibleTabId
  )
  const isTabDragActive = useTabDragActive()
  const activeStripId = activeClientHostedBrowserRowId ?? itemProjection.activeVisibleTabId
  const condense = useTabStripCondense({
    ids: stripIds,
    activeId: activeStripId,
    frozen: isTabDragActive,
    hasOverflow: tabStripNavigation.tabStripOverflowState.hasOverflow
  })
  // Only an overflowing strip has a chip whose dot and list need attention state.
  const attentionTerminalTabs = useMemo(
    () =>
      condense.hiddenIds.size === 0
        ? NO_TERMINAL_TABS
        : itemProjection.orderedItems.flatMap((item) =>
            item.type === 'terminal' ? [item.data] : []
          ),
    [condense.hiddenIds, itemProjection.orderedItems]
  )
  const attentionChatTabIds = useMemo(
    () =>
      condense.hiddenIds.size === 0
        ? NO_IDS
        : itemProjection.orderedItems.flatMap((item) =>
            item.type === 'agent-session' ? [item.id] : []
          ),
    [condense.hiddenIds, itemProjection.orderedItems]
  )
  const attentionIds = useTerminalTabAttentionIds(attentionTerminalTabs, attentionChatTabIds)
  const attachFileDropOwner = useEditorGroupFileDropOwner({ worktreeId, groupId })
  const { clearPendingNewTabMenuFocusOnUnmount } = createMenu
  const { setSurface } = condense
  const surfaceRef = useCallback(
    (node: HTMLDivElement | null) => {
      clearPendingNewTabMenuFocusOnUnmount(node)
      attachFileDropOwner(node)
      setSurface(node)
    },
    [attachFileDropOwner, clearPendingNewTabMenuFocusOnUnmount, setSurface]
  )
  const tabStripDragScroll = useTabStripDragScrollHandlers(tabStripNavigation.scrollTabStrip, {
    start: tabStripNavigation.tabStripOverflowState.canScrollStart,
    end: tabStripNavigation.tabStripOverflowState.canScrollEnd
  })

  return renderTabBarSurface(
    {
      props,
      runtime,
      createMenu,
      itemProjection,
      strip: resolveRenderedTabStrip({
        itemProjection,
        stripSortableIds,
        hiddenIds: condense.hiddenIds,
        allClientHostedBrowserRows: clientHostedBrowserRows
      }),
      tabStripNavigation,
      tabStripDragScroll,
      activeClientHostedBrowserRowId,
      itemActions,
      surfaceRef,
      condense,
      stripEntries,
      attentionIds
    },
    t
  )
}

export default React.memo(TabBarInner)
