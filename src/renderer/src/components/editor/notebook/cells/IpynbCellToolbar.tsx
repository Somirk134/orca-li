import type { ReactNode } from 'react'
import { ArrowDownToLine, ArrowUpToLine, Ellipsis, MoveDown, MoveUp, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { ShortcutKeyComboDetails } from '@/lib/keyboard/useShortcutLabel'
import { translate } from '@/i18n/i18n'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type { IpynbCellKind } from '../document/ipynb-parse'

const CELL_KINDS: readonly IpynbCellKind[] = ['code', 'markdown', 'raw']

function cellKindLabel(kind: IpynbCellKind, t: Translate = translate): string {
  return kind === 'code'
    ? t('auto.components.editor.IpynbViewer.7005960d73', 'Code')
    : kind === 'markdown'
      ? t('auto.components.editor.IpynbViewer.1833dbbc43', 'Markdown')
      : t('auto.components.editor.IpynbViewer.3e4cbf15ea', 'Raw')
}

export function IpynbToolbarButton({
  label,
  disabled = false,
  shortcut,
  onClick,
  children
}: {
  label: string
  disabled?: boolean
  shortcut?: ShortcutKeyComboDetails
  onClick: () => void
  children: ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        <span className="flex items-center gap-2">
          <span>{label}</span>
          {shortcut && shortcut.keys.length > 0 ? (
            <ShortcutKeyCombo keys={shortcut.keys} doubleTap={shortcut.doubleTap} />
          ) : null}
        </span>
      </TooltipContent>
    </Tooltip>
  )
}

export function IpynbCellToolbar({
  kind,
  canMoveUp,
  canMoveDown,
  onKindChange,
  onInsert,
  onMove,
  onDelete
}: {
  kind: IpynbCellKind
  canMoveUp: boolean
  canMoveDown: boolean
  onKindChange: (kind: IpynbCellKind) => void
  onInsert: (offset: 0 | 1, kind: IpynbCellKind) => void
  onMove: (direction: -1 | 1) => void
  onDelete: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="absolute -top-2 right-1 z-10 flex items-center rounded-md border border-border bg-background opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 has-[[data-state=open]]:opacity-100">
      <IpynbToolbarButton
        label={t('auto.components.editor.IpynbViewer.fd8ac707bc', 'Move cell up')}
        disabled={!canMoveUp}
        onClick={() => onMove(-1)}
      >
        <MoveUp />
      </IpynbToolbarButton>
      <IpynbToolbarButton
        label={t('auto.components.editor.IpynbViewer.27e064e2db', 'Move cell down')}
        disabled={!canMoveDown}
        onClick={() => onMove(1)}
      >
        <MoveDown />
      </IpynbToolbarButton>
      <IpynbToolbarButton
        label={t('auto.components.editor.IpynbViewer.781abd6926', 'Delete cell')}
        onClick={onDelete}
      >
        <Trash2 />
      </IpynbToolbarButton>
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t('auto.components.editor.IpynbViewer.8dbe39a152', 'More cell actions')}
              >
                <Ellipsis />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {t('auto.components.editor.IpynbViewer.8dbe39a152', 'More cell actions')}
          </TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => onInsert(0, 'code')}>
            <ArrowUpToLine />
            {t('auto.components.editor.IpynbViewer.53b839b8a0', 'Insert code cell above')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onInsert(1, 'code')}>
            <ArrowDownToLine />
            {t('auto.components.editor.IpynbViewer.b4208cad7e', 'Insert code cell below')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onInsert(0, 'markdown')}>
            <ArrowUpToLine />
            {t('auto.components.editor.IpynbViewer.ffc1ac2699', 'Insert markdown cell above')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onInsert(1, 'markdown')}>
            <ArrowDownToLine />
            {t('auto.components.editor.IpynbViewer.b42f6a9547', 'Insert markdown cell below')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>
            {t('auto.components.editor.IpynbViewer.fa8fd99cf1', 'Cell type')}
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={kind}
            onValueChange={(value) => {
              const nextKind = CELL_KINDS.find((candidate) => candidate === value)
              if (nextKind) {
                onKindChange(nextKind)
              }
            }}
          >
            {CELL_KINDS.map((candidate) => (
              <DropdownMenuRadioItem key={candidate} value={candidate}>
                {cellKindLabel(candidate, t)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
