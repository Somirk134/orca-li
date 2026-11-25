import { defineFixture } from '../../../../component-fixtures/component-fixture'
import type { HostHeaderRow } from '../../../../../../shared/sidebar-list/hosts/host-section-rows'
import { HostSectionHeader } from './HostSectionHeader'

const base: HostHeaderRow = {
  type: 'host-header',
  key: 'host:runtime:remote',
  hostId: 'runtime:remote',
  kind: 'runtime',
  label: 'Development server',
  detail: 'Orca server',
  health: 'available',
  collapsed: false,
  count: 1
}

const rows: HostHeaderRow[] = [base, { ...base, key: 'd', health: 'disconnected' }]

export const hostStates = defineFixture({
  width: 300,
  render: () => (
    <div className="flex flex-col gap-1 bg-sidebar py-2">
      {rows.map((row) => (
        <HostSectionHeader key={row.key} row={row} onToggle={() => undefined} />
      ))}
    </div>
  )
})
