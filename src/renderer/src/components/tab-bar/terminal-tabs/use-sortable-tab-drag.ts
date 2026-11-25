import { useSortable } from '@dnd-kit/sortable'
import type { TabDragItemData } from '../../tab-group/drag/tab-drag-data'

export function useSortableTabDrag(id: string, data: TabDragItemData) {
  const { attributes, listeners, setNodeRef } = useSortable({ id, data })
  return { attributes, listeners, setNodeRef }
}
