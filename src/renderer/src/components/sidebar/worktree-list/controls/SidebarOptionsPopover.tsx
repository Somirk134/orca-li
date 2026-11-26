import React, { useCallback, useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { OptionsFilterCountBadge } from './options-filter-count-badge'

/** A sidebar section's options button (sliders, filter-count badge) and the popover it opens. */
export function SidebarOptionsPopover({
  ariaLabel,
  tooltip,
  activeFilterCount,
  preserveWorkspaceBoardOpen = false,
  onMenuOpenChange,
  children
}: {
  ariaLabel: string
  tooltip: string
  activeFilterCount: number
  preserveWorkspaceBoardOpen?: boolean
  onMenuOpenChange?: (open: boolean) => void
  children: React.ReactNode
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const handleOpenChange = useCallback(
    (next: boolean) => {
      setOpen(next)
      onMenuOpenChange?.(next)
    },
    [onMenuOpenChange]
  )
  const preserveOpen = preserveWorkspaceBoardOpen ? '' : undefined
  return (
    <DropdownMenu modal={false} open={open} onOpenChange={handleOpenChange}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              type="button"
              className="relative text-muted-foreground"
              aria-label={ariaLabel}
              data-workspace-board-preserve-open={preserveOpen}
            >
              <SlidersHorizontal className="size-3.5" strokeWidth={2.25} />
              <OptionsFilterCountBadge count={activeFilterCount} />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          {tooltip}
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        side="right"
        align="start"
        sideOffset={8}
        className="w-72 pb-2"
        data-workspace-board-preserve-open={preserveOpen}
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
