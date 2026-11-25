import React, { useState } from 'react'
import type { ActivityBarPosition } from '../../../../../shared/ui-chrome/ui-chrome-types'
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import type { ActivityBarItem } from './activity-bar-buttons'
import { moveStripActivity, reorderActivityOrders } from './activity-bar-arrangement'

export function useActivityBarContextItem(): {
  itemId: string | null
  onContextMenu: React.MouseEventHandler<HTMLElement>
  onPointerDown: React.PointerEventHandler<HTMLElement>
} {
  const [itemId, setItemId] = useState<string | null>(null)
  const updateItemId = (event: React.SyntheticEvent<HTMLElement>): void => {
    const target = event.target
    setItemId(
      target instanceof Element
        ? (target.closest('[data-activity-item-id]')?.getAttribute('data-activity-item-id') ?? null)
        : null
    )
  }
  return {
    itemId,
    onContextMenu: updateItemId,
    onPointerDown: (event) => {
      if (event.pointerType !== 'mouse') {
        updateItemId(event)
      }
    }
  }
}

export function ActivityBarPositionMenu({
  currentPosition,
  onChangePosition,
  itemId,
  items,
  isBotPage = false,
  stripItemIds
}: {
  currentPosition: ActivityBarPosition
  onChangePosition: (pos: ActivityBarPosition) => void
  itemId?: string | null
  items: ActivityBarItem[]
  isBotPage?: boolean
  /** Top layout: moves run only among the tabs in the strip, not those under More. */
  stripItemIds?: ReadonlySet<string>
}): React.JSX.Element {
  const t = useTranslate()
  const hidden = useAppStore((s) => s.activityBarHidden)
  const setHidden = useAppStore((s) => s.setActivityBarHidden)
  const order = useAppStore((s) => s.activityBarOrder)
  const botOrder = useAppStore((s) => s.activityBarBotOrder)
  const setOrder = useAppStore((s) => s.setActivityBarOrder)
  const setBotOrder = useAppStore((s) => s.setActivityBarBotOrder)
  const shown = items
  // Top layout: a Move only steps between strip tabs; the tab itself is moved within every shown tab.
  const strip = stripItemIds ? shown.filter((item) => stripItemIds.has(item.id)) : shown
  const index = strip.findIndex((item) => item.id === itemId)
  // A tab under More has no strip neighbour to move past, so its Move items are not offered.
  const showMoves = !stripItemIds || index !== -1
  const selected = items.find((item) => item.id === itemId)
  const move = (offset: number): void => {
    const neighbour = strip[index + offset]
    if (!itemId || index === -1 || !neighbour) {
      return
    }
    const ids = moveStripActivity(
      shown.map((item) => item.id),
      new Set(strip.map((item) => item.id)),
      itemId,
      neighbour.id
    )
    if (!ids) {
      return
    }
    const next = reorderActivityOrders({ order, botOrder }, isBotPage, ids)
    if (isBotPage) {
      setBotOrder(next.botOrder)
    } else {
      setOrder(next.order)
    }
  }
  return (
    <ContextMenuContent data-activity-bar-menu="">
      {selected && showMoves && (
        <>
          {showMoves && (
            <>
              <ContextMenuItem disabled={index <= 0} onSelect={() => move(-1)}>
                {currentPosition === 'top'
                  ? t('activityBar.moveLeft', 'Move left')
                  : t('activityBar.moveUp', 'Move up')}
              </ContextMenuItem>
              <ContextMenuItem
                disabled={index === -1 || index === strip.length - 1}
                onSelect={() => move(1)}
              >
                {currentPosition === 'top'
                  ? t('activityBar.moveRight', 'Move right')
                  : t('activityBar.moveDown', 'Move down')}
              </ContextMenuItem>
            </>
          )}
          <ContextMenuSeparator />
        </>
      )}
      <ContextMenuItem
        disabled={order.length === 0 && botOrder.length === 0 && hidden.length === 0}
        onSelect={() => {
          setOrder([])
          setBotOrder([])
          setHidden([])
        }}
      >
        {t('activityBar.reset', 'Reset tab order')}
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuLabel>
        {t('auto.components.right.sidebar.index.864111caa2', 'Activity Bar Position')}
      </ContextMenuLabel>
      <ContextMenuRadioGroup
        value={currentPosition}
        onValueChange={(v) => onChangePosition(v as ActivityBarPosition)}
      >
        <ContextMenuRadioItem value="top">
          {t('auto.components.right.sidebar.index.7b415c39e9', 'Top')}
        </ContextMenuRadioItem>
        <ContextMenuRadioItem value="side">
          {t('auto.components.right.sidebar.index.70893f017b', 'Side')}
        </ContextMenuRadioItem>
      </ContextMenuRadioGroup>
    </ContextMenuContent>
  )
}
