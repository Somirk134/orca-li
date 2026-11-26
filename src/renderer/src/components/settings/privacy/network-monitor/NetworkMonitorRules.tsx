import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import type { NetworkMonitorRule } from '../../../../../../shared/network-monitor/network-monitor-types'
import { SettingsGroupSubsection } from '../../section-layout/SettingsGroup'

export function NetworkMonitorRules({
  rules,
  disabled,
  onAdd,
  onRemove
}: {
  rules: readonly NetworkMonitorRule[]
  disabled: boolean
  onAdd: (rule: NetworkMonitorRule) => Promise<boolean>
  onRemove: (index: number) => void
}): React.JSX.Element {
  const t = useTranslate()
  const id = useId()
  const [domain, setDomain] = useState('')
  const [includeSubdomains, setIncludeSubdomains] = useState(true)
  return (
    <SettingsGroupSubsection
      title={t('settings.networkMonitor.rules', 'Blocked domains')}
      description={t(
        'settings.networkMonitor.rulesDescription',
        'Rules block future covered requests while monitoring is enabled.'
      )}
    >
      <form
        className="space-y-3 pb-3"
        onSubmit={(event) => {
          event.preventDefault()
          const submitted = domain.trim()
          if (!submitted || disabled) {
            return
          }
          void onAdd({ domain: submitted, includeSubdomains }).then((saved) => {
            if (saved) {
              setDomain((current) => (current.trim() === submitted ? '' : current))
            }
          })
        }}
      >
        <div className="space-y-1">
          <Label htmlFor={`${id}-domain`}>{t('settings.networkMonitor.domain', 'Domain')}</Label>
          <div className="flex gap-2">
            <Input
              id={`${id}-domain`}
              value={domain}
              onChange={(event) => setDomain(event.target.value)}
              placeholder={t('settings.networkMonitor.domainPlaceholder', 'example.com')}
              autoComplete="off"
              spellCheck={false}
              disabled={disabled}
            />
            <Button type="submit" size="sm" disabled={disabled || !domain.trim()}>
              {t('settings.networkMonitor.addRule', 'Add rule')}
            </Button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id={`${id}-subdomains`}
            checked={includeSubdomains}
            disabled={disabled}
            onCheckedChange={(checked) => setIncludeSubdomains(checked === true)}
          />
          <Label htmlFor={`${id}-subdomains`}>
            {t('settings.networkMonitor.includeSubdomains', 'Include subdomains')}
          </Label>
        </div>
      </form>
      {rules.length ? (
        <ul className="divide-y divide-border border-t border-border">
          {rules.map((rule, index) => (
            <li key={rule.domain} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="break-all font-mono text-xs">{rule.domain}</p>
                <p className="text-xs text-muted-foreground">
                  {rule.includeSubdomains
                    ? t('settings.networkMonitor.withSubdomains', 'This domain and subdomains')
                    : t('settings.networkMonitor.exactDomain', 'This domain only')}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={disabled}
                aria-label={t('settings.networkMonitor.removeDomain', 'Remove {{domain}}', {
                  domain: rule.domain
                })}
                onClick={() => onRemove(index)}
              >
                {t('common.remove', 'Remove')}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pb-3 text-xs text-muted-foreground">
          {t('settings.networkMonitor.noRules', 'No domains are blocked.')}
        </p>
      )}
    </SettingsGroupSubsection>
  )
}
