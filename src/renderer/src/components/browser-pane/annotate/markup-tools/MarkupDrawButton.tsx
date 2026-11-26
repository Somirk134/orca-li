import React from 'react'
import { PenTool } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'

export type MarkupDrawButtonProps = {
  onClick: () => void
  disabled?: boolean
  active?: boolean
}

/** Standalone Draw for surfaces without the element picker (remote and client-hosted pages). */
export function MarkupDrawButton({
  onClick,
  disabled,
  active
}: MarkupDrawButtonProps): React.JSX.Element {
  const t = useTranslate()
  const label = t('auto.components.browser-pane.markup.drawButton', 'Draw on screenshot')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* Why: wrap in a span so the tooltip still fires when disabled. */}
        <span className="inline-flex">
          <Button
            size="icon-xs"
            variant={active ? 'default' : 'muted-field-icon'}
            onClick={onClick}
            disabled={disabled}
            aria-label={label}
            aria-pressed={active}
          >
            <PenTool className="size-3.5" />
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
