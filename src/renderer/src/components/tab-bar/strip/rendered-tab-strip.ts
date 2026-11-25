import type { DropIndicator } from './drop-indicator'
import type { TabBarItem } from '../model/tab-bar-item-model'
import { buildTabDropIndicators } from '../model/tab-bar-item-model'
import type { TabBarItemProjection } from '../model/use-tab-bar-item-projection'
import type { ClientHostedBrowserRow } from '../../../../../shared/browser/client-hosting/client-hosted-browser-rows'

export type RenderedTabStrip = {
  /** Tabs currently visible in the strip. */
  orderedItems: TabBarItem[]
  /** The strip's rendered sortable ids. */
  sortableIds: string[]
  dropIndicatorByVisibleId: Map<string, DropIndicator>
  clientHostedBrowserRows: readonly ClientHostedBrowserRow[]
  /** The strip itself renders a tab, so it keeps its 40px floor. */
  stripRendersTabs: boolean
}

/** Hidden tabs are not rendered, so dnd-kit, windowing and the drop bar work over the rendered sequence only. */
export function resolveRenderedTabStrip({
  itemProjection,
  stripSortableIds,
  hiddenIds,
  allClientHostedBrowserRows
}: {
  itemProjection: TabBarItemProjection
  stripSortableIds: string[]
  hiddenIds: ReadonlySet<string>
  allClientHostedBrowserRows: readonly ClientHostedBrowserRow[]
}): RenderedTabStrip {
  const allItems = itemProjection.orderedItems
  const orderedItems =
    hiddenIds.size === 0 ? allItems : allItems.filter((item) => !hiddenIds.has(item.id))
  const clientHostedBrowserRows =
    hiddenIds.size === 0
      ? allClientHostedBrowserRows
      : allClientHostedBrowserRows.filter((row) => !hiddenIds.has(row.browserPageId))
  return {
    orderedItems,
    sortableIds:
      hiddenIds.size === 0 ? stripSortableIds : stripSortableIds.filter((id) => !hiddenIds.has(id)),
    dropIndicatorByVisibleId:
      hiddenIds.size === 0
        ? itemProjection.dropIndicatorByVisibleId
        : buildTabDropIndicators(orderedItems, itemProjection.hoveredInsertion),
    clientHostedBrowserRows,
    stripRendersTabs: orderedItems.length + clientHostedBrowserRows.length > 0
  }
}

/** Hide the new-tab button whole below the strip's tab-and-action width floor. */
export function newTabButtonHideClassName(strip: RenderedTabStrip, hasHiddenTabs: boolean): string {
  return strip.orderedItems.length + strip.clientHostedBrowserRows.length === 0 && !hasHiddenTabs
    ? ''
    : '@max-[86px]/tab-strip:hidden'
}

export function stripSizeClassName(strip: RenderedTabStrip): string {
  return `shrink ${strip.stripRendersTabs ? 'min-w-10' : 'min-w-0'}`
}
