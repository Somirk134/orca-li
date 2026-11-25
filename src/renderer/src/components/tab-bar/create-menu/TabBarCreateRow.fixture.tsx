import { FilePlus, FileText, Globe, TerminalSquare } from 'lucide-react'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { cn } from '@/lib/class-names'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { TabBarCreateRow } from './TabBarCreateRow'
import type { TabBarCreateRowItem } from './tab-bar-create-row-item'

const noop = (): void => {}
const ICON = 'size-4'

const BUILT_IN: TabBarCreateRowItem[] = [
  {
    id: 'terminal',
    locked: true,
    label: 'New Terminal',
    icon: <TerminalSquare className={ICON} />,
    actionId: 'tab.newTerminal',
    run: noop
  },
  {
    id: 'browser',
    label: 'New Browser Tab',
    icon: <Globe className={ICON} />,
    actionId: 'tab.newBrowser',
    run: noop
  },
  {
    id: 'markdown',
    label: 'New Markdown',
    icon: <FilePlus className={ICON} />,
    actionId: 'tab.newMarkdown',
    run: noop
  },
  {
    id: 'open-markdown',
    label: 'Open Markdown...',
    icon: <FileText className={ICON} />,
    actionId: 'tab.openMarkdown',
    run: noop
  }
]

function Menu({
  items,
  className
}: {
  items: TabBarCreateRowItem[]
  className?: string
}): React.JSX.Element {
  return (
    <div className={cn('flex h-[260px] items-start bg-background p-3', className)}>
      <DropdownMenu defaultOpen modal={false}>
        <DropdownMenuTrigger>+</DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-72">
          <div className="-mx-1 -mt-1 flex h-9 items-center px-3 text-xs text-muted-foreground">
            Search tabs, files, URLs, agents…
          </div>
          <DropdownMenuSeparator className="my-0 mb-1.5" />
          <TabBarCreateRow items={items} customizable layoutSetting="newTabMenuLayout" />
          <DropdownMenuSeparator />
          <DropdownMenuItem>Claude</DropdownMenuItem>
          <DropdownMenuItem>Codex</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

export const fits = defineFixture({ width: 340, render: () => <Menu items={BUILT_IN} /> })

export const customizer = defineFixture({
  width: 640,
  render: () => <Menu items={BUILT_IN} className="h-[340px]" />,
  interact: async (frame) => {
    await new Promise(requestAnimationFrame)
    const trigger = frame.ownerDocument.querySelector<HTMLElement>(
      '[data-slot="dropdown-menu-sub-trigger"]'
    )
    trigger?.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))
    trigger?.click()
    await new Promise((resolve) => setTimeout(resolve, 120))
  }
})

export const customizerHiddenTooltip = defineFixture({
  ...customizer,
  interact: async (frame) => {
    await customizer.interact?.(frame)
    const infoButton = frame.ownerDocument.querySelector<HTMLElement>(
      'button[aria-label="Hidden items still open from search and their shortcuts."]'
    )
    infoButton?.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' })
    )
    await new Promise((resolve) => setTimeout(resolve, 700))
  }
})
