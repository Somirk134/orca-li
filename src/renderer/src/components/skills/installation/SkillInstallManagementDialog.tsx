import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Dialog } from '@/components/ui/dialog'
import { useAppStore } from '@/store/index'
import type {
  ManagedSkillInstall,
  SkillInstallResult
} from '../../../../../shared/skills/installation/skill-install-contract'
import { notifyInstalledAgentSkillsChanged } from '@/hooks/skills/discovery/installed-agent-skill-discovery'
import { skillInstallManagementCopy } from './skill-install-management-copy'
import { summarizeManagedSkillRemoval } from './skill-managed-removal-summary'
import {
  groupManagedSkillInstalls,
  type SkillManagedInstallGroup
} from './skill-managed-install-groups'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import { SkillInstallManagementDialogContent } from './SkillInstallManagementDialogContent'

export function SkillInstallManagementDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const copy = skillInstallManagementCopy(t)
  const runtimeEnvironments = useAppStore((state) => state.runtimeEnvironments)
  const [environmentId, setEnvironmentId] = useState('local')
  const [installs, setInstalls] = useState<ManagedSkillInstall[]>([])
  const [selectedKey, setSelectedKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [result, setResult] = useState<SkillInstallResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const loadGeneration = useRef(0)

  const groups = useMemo(() => groupManagedSkillInstalls(installs), [installs])
  const selected = useMemo(
    () => groups.find((group) => group.key === selectedKey) ?? null,
    [groups, selectedKey]
  )

  const load = useCallback(async (): Promise<void> => {
    const generation = ++loadGeneration.current
    if (!open) {
      return
    }
    setBusy(true)
    setError(null)
    try {
      const operation = await window.api.skills.listManagedInstalls(
        environmentId === 'local' ? undefined : environmentId
      )
      if (generation !== loadGeneration.current) {
        return
      }
      if (operation.status !== 'ok') {
        setError(operation.message)
        return
      }
      setInstalls(operation.value)
      setSelectedKey('')
      setNotice(null)
    } catch (cause) {
      if (generation !== loadGeneration.current) {
        return
      }
      console.warn('[skills] managed install listing failed:', cause)
      setError(
        translate(
          'auto.components.skills.install.inspectManagedFailed',
          'Orca could not inspect managed installs on this machine.'
        )
      )
    } finally {
      if (generation === loadGeneration.current) {
        setBusy(false)
      }
    }
  }, [environmentId, open])

  useEffect(() => {
    void load()
  }, [load])

  const selectInstall = (group: SkillManagedInstallGroup): void => {
    setSelectedKey(group.key)
    setError(null)
    setNotice(null)
    setResult(null)
    setConfirmRemove(false)
  }

  const collapse = (): void => {
    setSelectedKey('')
    setResult(null)
    setConfirmRemove(false)
  }

  const remove = async (discardLocal = false): Promise<void> => {
    if (!selected) {
      return
    }
    if (!confirmRemove && !discardLocal) {
      setConfirmRemove(true)
      return
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const targets = selected.installs
      const operations = await Promise.all(
        targets.map((install) =>
          window.api.skills.removeInstall({
            ...(environmentId === 'local' ? {} : { environmentId }),
            name: install.name,
            destination: install.destination,
            ...(discardLocal ? { conflictResolution: 'replace-and-discard-local' as const } : {})
          })
        )
      )
      const unsupported = operations.find((operation) => operation.status !== 'ok')
      if (unsupported?.status === 'unsupported') {
        setError(unsupported.message)
        return
      }
      const summary = summarizeManagedSkillRemoval(operations, selected.installs.length)
      setResult(summary.lastResult)
      setNotice(summary.notice)
      if (summary.removed > 0) {
        notifyInstalledAgentSkillsChanged()
      }
      if (summary.complete) {
        await load()
      }
    } catch (cause) {
      console.warn('[skills] managed removal failed:', cause)
      setError(
        t('auto.components.skills.install.removeFailed', 'Orca could not safely remove this skill.')
      )
    } finally {
      setBusy(false)
    }
  }

  const close = (): void => {
    loadGeneration.current += 1
    setSelectedKey('')
    setError(null)
    setNotice(null)
    setResult(null)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && close()}>
      <SkillInstallManagementDialogContent
        busy={busy}
        confirmRemove={confirmRemove}
        copy={copy}
        environmentId={environmentId}
        error={error}
        groups={groups}
        installs={installs}
        notice={notice}
        result={result}
        runtimeEnvironments={runtimeEnvironments}
        selectedKey={selectedKey}
        onClose={close}
        onEnvironmentChange={setEnvironmentId}
        onOpenChange={(group, next) => (next ? selectInstall(group) : collapse())}
        onRemove={(discardLocal) => void remove(discardLocal)}
      />
    </Dialog>
  )
}
