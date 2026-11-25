import { useState } from 'react'
import { Activity, Files, Plug } from 'lucide-react'
import { SidebarToggleIcon } from '@/components/icons/SidebarToggleIcon'
import { defineFixture } from '../../component-fixtures/component-fixture'
import type { ActiveRightSidebarTab } from '../../../../shared/ui-chrome/ui-chrome-types'
import type { ActivityBarItem } from './activity-bar/activity-bar-buttons'
import { getTopActivityBarLayout } from './activity-bar/activity-bar-overflow'
import { useMeasuredWidth } from './layout/right-sidebar-measured-width'
import { RIGHT_SIDEBAR_TOP_ACTIVITY_STRIP_PADDING } from './layout/right-sidebar-titlebar-drag-regions'
import { RightSidebarTopActivityBar } from './activity-bar/right-sidebar-top-activity-bar'

const BOT_PAGE_ITEMS: ActivityBarItem[] = [
  {
    id: 'bot-activity',
    icon: Activity,
    title: 'Activity',
    shortcut: '',
    botOnly: true,
    labeledTab: true
  },
  {
    id: 'bot-connectors',
    icon: Plug,
    title: 'Connectors',
    shortcut: '',
    botPageOnly: true,
    labeledTab: true
  },
  { id: 'explorer', icon: Files, title: 'Files', shortcut: '', onBotPage: true, labeledTab: true }
]

// Measures its strip and opens the tab you pick, as the sidebar does, so More can be used.
function BotPageBar({
  width,
  activeTab: initialTab,
  items = BOT_PAGE_ITEMS
}: {
  width: number
  activeTab: ActiveRightSidebarTab
  items?: ActivityBarItem[]
}): React.JSX.Element {
  const [activeTab, setActiveTab] = useState(initialTab)
  const [stripWidth, setStripWidth] = useState<number | null>(null)
  const stripRef = useMeasuredWidth(setStripWidth)
  return (
    <div className="bg-sidebar text-foreground" style={{ width }}>
      <RightSidebarTopActivityBar
        hasDesktopWindowChrome={false}
        topActivityStripRef={stripRef}
        topActivityLayout={getTopActivityBarLayout(
          items,
          stripWidth,
          activeTab,
          RIGHT_SIDEBAR_TOP_ACTIVITY_STRIP_PADDING
        )}
        effectiveTab={activeTab}
        onSelectTab={setActiveTab}
        checksStatus={null}
        closeButton={
          <button type="button" className="sidebar-toggle mr-1" aria-label="Toggle right sidebar">
            <SidebarToggleIcon side="right" size={16} />
          </button>
        }
        activityBarPosition="top"
        onChangeActivityBarPosition={() => {}}
        arrangementItems={items}
      />
      <div className="h-6" />
    </div>
  )
}

export const connectorsOpen = defineFixture({
  width: 440,
  render: () => <BotPageBar width={400} activeTab="bot-connectors" />
})

export const activityOpenWithCount = defineFixture({
  width: 440,
  render: () => (
    <BotPageBar
      width={400}
      activeTab="bot-activity"
      items={BOT_PAGE_ITEMS.map((item) =>
        item.id === 'bot-activity' ? { ...item, count: 2, countLabel: '2 need you' } : item
      )}
    />
  )
})

export const narrowest = defineFixture({
  width: 260,
  render: () => <BotPageBar width={220} activeTab="bot-connectors" />
})

// A closed tab drops its title at this width, so its count is a badge on the icon, fully inside the bar.
const withActivityCount = (count: number) =>
  BOT_PAGE_ITEMS.map((item) =>
    item.id === 'bot-activity' ? { ...item, count, countLabel: `${count} need you` } : item
  )

export const narrowestWithClosedCount = defineFixture({
  width: 260,
  render: () => <BotPageBar width={220} activeTab="bot-connectors" items={withActivityCount(3)} />
})

export const narrowestWithClosedTwoDigitCount = defineFixture({
  width: 260,
  render: () => <BotPageBar width={220} activeTab="bot-connectors" items={withActivityCount(12)} />
})
