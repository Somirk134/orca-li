import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import type {
  ManagedSkillInstall,
  SkillInstallResult
} from '../../../../../shared/skills/installation/skill-install-contract'
import type { skillInstallManagementCopy } from './skill-install-management-copy'
import { skillInstallResultLabel } from './skill-install-result-label'
import { SkillInstallMachineSelect } from './SkillInstallMachineSelect'
import { SkillInstallManagementStatus } from './SkillInstallManagementStatus'
import { SkillManagedInstallRow } from './SkillManagedInstallRow'
import type { SkillManagedInstallGroup } from './skill-managed-install-groups'
import { useTranslate } from '@/i18n/use-translate'

type SkillInstallManagementDialogContentProps = {
  busy: boolean
  confirmRemove: boolean
  copy: ReturnType<typeof skillInstallManagementCopy>
  environmentId: string
  error: string | null
  groups: SkillManagedInstallGroup[]
  installs: ManagedSkillInstall[]
  notice: string | null
  result: SkillInstallResult | null
  runtimeEnvironments: readonly { id: string; name: string }[]
  selectedKey: string
  onClose: () => void
  onEnvironmentChange: (value: string) => void
  onOpenChange: (group: SkillManagedInstallGroup, open: boolean) => void
  onRemove: (discardLocal?: boolean) => void
}

export function SkillInstallManagementDialogContent({
  busy,
  confirmRemove,
  copy,
  environmentId,
  error,
  groups,
  installs,
  notice,
  result,
  runtimeEnvironments,
  selectedKey,
  onClose,
  onEnvironmentChange,
  onOpenChange,
  onRemove
}: SkillInstallManagementDialogContentProps): React.JSX.Element {
  const t = useTranslate()
  const destructiveConflict =
    result?.status === 'conflict' ||
    Boolean(
      groups
        .find((group) => group.key === selectedKey)
        ?.installs.some((install) => install.state === 'modified')
    )

  return (
    <DialogContent className="max-h-[calc(100vh-3rem)] overflow-x-hidden overflow-y-auto scrollbar-sleek sm:max-w-2xl [&>*]:min-w-0">
      <DialogHeader>
        <DialogTitle>{copy.title}</DialogTitle>
        <DialogDescription>{copy.description}</DialogDescription>
      </DialogHeader>
      <SkillInstallMachineSelect
        value={environmentId}
        onChange={onEnvironmentChange}
        localLabel={copy.localMachine}
        environments={runtimeEnvironments}
      />
      {busy && installs.length === 0 ? <Loader2 className="mx-auto size-5 animate-spin" /> : null}
      {!busy && installs.length === 0 ? (
        <p className="rounded-md border border-border p-4 text-sm text-muted-foreground">
          {copy.noInstalls}
        </p>
      ) : null}
      {groups.length > 0 ? (
        <ul className="divide-y divide-border rounded-md border border-border">
          {groups.map((group) => (
            <SkillManagedInstallRow
              key={group.key}
              group={group}
              open={selectedKey === group.key}
              busy={busy}
              confirmRemove={selectedKey === group.key && confirmRemove}
              editedWarning={selectedKey === group.key && destructiveConflict}
              onOpenChange={(next) => onOpenChange(group, next)}
              onRemove={onRemove}
            />
          ))}
        </ul>
      ) : null}
      <SkillInstallManagementStatus
        resultLabel={result ? skillInstallResultLabel(result, t) : null}
        error={error}
        notice={notice}
      />
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
          {copy.close}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
