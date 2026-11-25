import React from 'react'
import { HostRowIcon } from '../../host-picker/host-row-icon'
import { RunTargetRow } from './RunTargetComboboxRow'
import type { RunTargetHostOption, RunTargetRowModel } from './run-target-options'

/** The scrolling rows of the run-target picker; Add host is pinned below them. */
export default function RunTargetRowList({
  rows,
  armedKey,
  listId,
  selectedHostId,
  onArm,
  onSelectHost
}: {
  rows: readonly RunTargetRowModel[]
  armedKey: string | null
  listId: string
  selectedHostId: string | null
  onArm: (key: string) => void
  onSelectHost: (option: RunTargetHostOption) => void
}): React.JSX.Element {
  return (
    <>
      {rows.map((row) => {
        if (row.kind === 'add-host') {
          return null
        }
        const armed = armedKey === row.key
        const optionId = armed ? `${listId}-armed` : undefined
        const { option } = row
        const select = () => onSelectHost(option)
        return (
          <RunTargetRow
            key={row.key}
            icon={option.icon ?? <HostRowIcon hostId={option.hostId} />}
            label={option.label}
            detail={option.detail}
            description={option.description}
            armed={armed}
            current={option.id === selectedHostId}
            dimmed={!option.available}
            disabled={!option.onSelect && !option.trailing}
            optionId={optionId}
            onArm={() => onArm(row.key)}
            onCommit={select}
            trailing={option.trailing?.(select)}
          />
        )
      })}
    </>
  )
}
