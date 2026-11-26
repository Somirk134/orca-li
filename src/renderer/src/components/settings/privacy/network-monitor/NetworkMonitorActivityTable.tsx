import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { formatBytes } from '../../../../../../shared/text/format-bytes'
import type {
  NetworkMonitorActivity,
  NetworkMonitorRule
} from '../../../../../../shared/network-monitor/network-monitor-types'

const ACTIVITY_TIME_FORMAT: Intl.DateTimeFormatOptions = { timeStyle: 'medium' }

export function NetworkMonitorActivityTable({
  entries,
  rules,
  disabled,
  onBlock
}: {
  entries: readonly NetworkMonitorActivity[]
  rules: readonly NetworkMonitorRule[]
  disabled: boolean
  onBlock: (domain: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const sourceLabels = {
    'app-http': t('settings.networkMonitor.sourceApp', 'App HTTP client'),
    desktop: t('settings.networkMonitor.sourceDesktop', 'Desktop'),
    browser: t('settings.networkMonitor.sourceBrowser', 'Embedded browser'),
    terminal: t('settings.networkMonitor.sourceTerminal', 'Terminal proxy'),
    agent: t('settings.networkMonitor.sourceAgent', 'Agent proxy')
  }
  const decisionLabels = {
    allowed: t('settings.networkMonitor.allowed', 'Allowed'),
    blocked: t('settings.networkMonitor.blocked', 'Blocked'),
    unavailable: t(
      'settings.networkMonitor.blockedUnavailable',
      'Blocked because settings are unavailable'
    )
  }
  return (
    <div className="scrollbar-sleek max-h-80 overflow-auto pb-3">
      <table className="w-full text-left text-xs">
        <caption className="sr-only">
          {t('settings.networkMonitor.activity', 'Recent network activity')}
        </caption>
        <thead className="sticky top-0 bg-card text-muted-foreground">
          <tr className="border-b border-border">
            <th scope="col" className="py-2 pr-3 font-medium">
              {t('settings.networkMonitor.destination', 'Destination')}
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              {t('settings.networkMonitor.result', 'Result')}
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              {t('settings.networkMonitor.source', 'Source')}
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              {t('settings.networkMonitor.time', 'Time')}
            </th>
            <th scope="col" className="py-2 pl-3 font-medium">
              <span className="sr-only">{t('settings.networkMonitor.actions', 'Actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {entries.map((entry) => (
            <tr key={entry.id}>
              <td className="py-2 pr-3 align-top">
                <p className="font-mono">{entry.domain}</p>
                <p className="mt-0.5 text-muted-foreground">
                  {entry.protocol.toUpperCase()} · {entry.port}
                </p>
                {entry.matchedRule ? (
                  <p className="mt-0.5 text-muted-foreground">
                    {t('settings.networkMonitor.matchedRule', 'Rule {{domain}}', {
                      domain: entry.matchedRule.domain
                    })}
                  </p>
                ) : null}
              </td>
              <td
                className={cn(
                  'px-3 py-2 align-top',
                  entry.decision !== 'allowed' && 'text-destructive'
                )}
              >
                {decisionLabels[entry.decision]}
                {entry.bytesSent !== undefined && entry.bytesReceived !== undefined ? (
                  <p className="mt-0.5 whitespace-nowrap text-muted-foreground">
                    {t(
                      'settings.networkMonitor.transferred',
                      'Sent {{sent}} · received {{received}}',
                      {
                        sent: formatBytes(entry.bytesSent),
                        received: formatBytes(entry.bytesReceived)
                      }
                    )}
                  </p>
                ) : null}
                {entry.connectionState ? (
                  <p className="mt-0.5 text-muted-foreground">
                    {entry.connectionState === 'open'
                      ? t('settings.networkMonitor.connectionOpen', 'Connection open')
                      : t('settings.networkMonitor.connectionClosed', 'Connection closed')}
                  </p>
                ) : null}
              </td>
              <td className="px-3 py-2 align-top">{sourceLabels[entry.source]}</td>
              <td className="px-3 py-2 whitespace-nowrap align-top">
                <time dateTime={new Date(entry.timestamp).toISOString()}>
                  {uiDateTimeFormat(ACTIVITY_TIME_FORMAT, intlLocale).format(entry.timestamp)}
                </time>
              </td>
              <td className="py-2 pl-3 align-top">
                <Button
                  type="button"
                  variant="ghost-inset"
                  size="xs"
                  disabled={disabled || rules.some((rule) => rule.domain === entry.domain)}
                  onClick={() => onBlock(entry.domain)}
                >
                  {t('settings.networkMonitor.blockDomain', 'Block domain')}
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
