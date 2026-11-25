import { Unlink } from 'lucide-react'
import React from 'react'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'

export function WorktreeRemoveParentMenuItem({
  onSelect,
  disabled
}: {
  onSelect: () => void
  disabled: boolean
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <DropdownMenuItem onSelect={onSelect} disabled={disabled}>
      <Unlink className="size-3.5" />
      {t('auto.components.sidebar.WorktreeContextMenu.579b1a8e61', 'Remove from Parent')}
    </DropdownMenuItem>
  )
}
