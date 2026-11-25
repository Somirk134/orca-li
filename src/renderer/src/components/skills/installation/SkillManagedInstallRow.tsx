import { ChevronRight, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/class-names'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import type { SkillManagedInstallGroup } from './skill-managed-install-groups'
import {
  managedInstalledOnLabel,
  managedInstallScopeLabel,
  managedInstallStateNote,
  managedInstallTitle,
  managedSkillStateNote
} from './skill-managed-install-labels'

function SkillLines({ group }: { group: SkillManagedInstallGroup }): React.JSX.Element {
  const t = useTranslate()
  return (
    <ul className="space-y-1">
      {group.installs.map((install) => {
        const note = managedSkillStateNote(install.state, t)
        return (
          <li key={install.name} className="flex items-baseline justify-between gap-3 text-xs">
            <span className="min-w-0 truncate">{install.name}</span>
            {note ? <span className="shrink-0 text-muted-foreground">{note}</span> : null}
          </li>
        )
      })}
    </ul>
  )
}

export function SkillManagedInstallRow({
  group,
  open,
  busy,
  confirmRemove,
  editedWarning,
  onOpenChange,
  onRemove
}: {
  group: SkillManagedInstallGroup
  open: boolean
  busy: boolean
  confirmRemove: boolean
  editedWarning: boolean
  onOpenChange: (open: boolean) => void
  onRemove: (discardLocal?: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const stateNote = managedInstallStateNote(group, t)
  const installedOn = managedInstalledOnLabel(group, t, intlLocale)

  return (
    <li>
      <Collapsible open={open} onOpenChange={onOpenChange} className="group/install">
        <CollapsibleTrigger className="flex w-full items-center gap-3 px-3 py-2 text-left outline-none focus-visible:ring-1 focus-visible:ring-ring">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">
              {managedInstallTitle(group, t)}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {group.installs.map((install) => install.name).join(', ')}
              {' · '}
              {managedInstallScopeLabel(group, t)}
            </span>
          </span>
          {stateNote ? (
            <span className="shrink-0 text-[11px] text-foreground">{stateNote}</span>
          ) : null}
          {installedOn ? (
            <span className="shrink-0 text-[11px] text-muted-foreground">{installedOn}</span>
          ) : null}
          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]/install:rotate-90" />
        </CollapsibleTrigger>
        <CollapsibleContent className="collapsible-height-content space-y-3 px-3 pb-3">
          {group.installs.length > 1 ? <SkillLines group={group} /> : null}
          {editedWarning ? (
            <p className="text-xs text-muted-foreground" role="alert">
              {t(
                'auto.components.skills.managedInstall.editedWarning',
                'Your edits are kept unless you choose to discard them.'
              )}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              variant={confirmRemove ? 'destructive' : 'outline'}
              size="sm"
              className={cn(!confirmRemove && 'text-muted-foreground hover:text-destructive')}
              disabled={busy}
              onClick={() => onRemove()}
            >
              <Trash2 className="size-3.5" />
              {confirmRemove
                ? t('auto.components.skills.managedInstall.confirmRemove', 'Confirm remove')
                : t('auto.components.skills.managedInstall.remove', 'Remove')}
            </Button>
            {editedWarning ? (
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => onRemove(true)}>
                {t('auto.components.skills.managedInstall.discardEditsRemove', 'Discard & remove')}
              </Button>
            ) : null}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  )
}
