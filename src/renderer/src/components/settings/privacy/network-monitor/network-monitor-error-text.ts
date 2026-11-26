import type { Translate } from '@/i18n/use-translate'

const conflictMessage = 'Network monitoring settings changed. Reload them and try again.'
const syncMessage =
  'Network settings were saved, but the process proxy could not be synchronized. Reload settings and try again.'

function matchesMessage(error: unknown, message: string): boolean {
  return error instanceof Error && error.message.endsWith(message)
}

export function isNetworkMonitorConflict(error: unknown): boolean {
  return matchesMessage(error, conflictMessage) || matchesMessage(error, syncMessage)
}

export function networkMonitorErrorText(error: unknown, t: Translate): string {
  const messages = [
    [
      syncMessage,
      t(
        'settings.networkMonitor.errorProxySync',
        'Network settings were saved, but the process proxy could not be synchronized. Reload settings and try again.'
      )
    ],
    [
      conflictMessage,
      t(
        'settings.networkMonitor.errorConflict',
        'Network monitoring settings changed. Reload them and try again.'
      )
    ],
    [
      'The network monitoring configuration could not be saved.',
      t(
        'settings.networkMonitor.errorSave',
        'The network monitoring configuration could not be saved.'
      )
    ],
    [
      'The network monitoring configuration is invalid.',
      t('settings.networkMonitor.errorConfig', 'The network monitoring configuration is invalid.')
    ],
    [
      'Enter a domain or IP address without a URL, port, or path.',
      t(
        'settings.networkMonitor.errorDomain',
        'Enter a domain or IP address without a URL, port, or path.'
      )
    ],
    [
      'IP address rules cannot include subdomains.',
      t('settings.networkMonitor.errorIpSubdomains', 'IP address rules cannot include subdomains.')
    ],
    [
      'Use up to 200 valid network blocking rules.',
      t('settings.networkMonitor.errorRuleLimit', 'Use up to 200 valid network blocking rules.')
    ],
    [
      'Choose an activity limit between 1 and 1,000.',
      t(
        'settings.networkMonitor.errorActivityLimit',
        'Choose an activity limit between 1 and 1,000.'
      )
    ],
    [
      'Network monitoring is not supported on this host.',
      t(
        'settings.networkMonitor.errorUnsupported',
        'Network monitoring is not supported on this host.'
      )
    ]
  ] as const
  const message = messages.find(([text]) => matchesMessage(error, text))
  return (
    message?.[1] ??
    t(
      'settings.networkMonitor.errorRequest',
      'Could not complete the request on this host. Check its connection and try again.'
    )
  )
}
