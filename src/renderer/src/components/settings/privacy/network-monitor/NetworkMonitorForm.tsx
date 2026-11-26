import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import type {
  NetworkMonitorActivityPage,
  NetworkMonitorApi,
  NetworkMonitorRule,
  NetworkMonitorState
} from '../../../../../../shared/network-monitor/network-monitor-types'
import { SettingsSwitchRow } from '../../form-controls/SettingsFormControls'
import { SettingsGroupSubsection } from '../../section-layout/SettingsGroup'
import { NetworkMonitorActivityTable } from './NetworkMonitorActivityTable'
import { NetworkMonitorRules } from './NetworkMonitorRules'
import { NetworkMonitorResetDialog } from './NetworkMonitorResetDialog'
import { isNetworkMonitorConflict, networkMonitorErrorText } from './network-monitor-error-text'

export function NetworkMonitorForm({ api }: { api: NetworkMonitorApi }): React.JSX.Element {
  const t = useTranslate()
  const [config, setConfig] = useState<NetworkMonitorState | null>(null)
  const [activity, setActivity] = useState<NetworkMonitorActivityPage | null>(null)
  const [busy, setBusy] = useState(true)
  const [failure, setFailure] = useState<unknown>(null)
  const [conflict, setConflict] = useState(false)
  const [resetRevision, setResetRevision] = useState<string | null>(null)
  const mounted = useRef(false)
  const operation = useRef(false)
  useEffect(() => {
    mounted.current = true
    operation.current = true
    void api
      .getState()
      .then((state) => {
        if (mounted.current) {
          setConfig(state)
        }
      })
      .catch((error) => {
        if (mounted.current) {
          setFailure(error)
        }
      })
      .finally(() => {
        if (mounted.current) {
          operation.current = false
          setBusy(false)
        }
      })
    return () => {
      mounted.current = false
    }
  }, [api])
  const run = async (request: () => Promise<void>): Promise<boolean> => {
    if (operation.current) {
      return false
    }
    operation.current = true
    setBusy(true)
    setFailure(null)
    try {
      await request()
      return mounted.current
    } catch (error) {
      if (mounted.current) {
        setFailure(error)
        if (isNetworkMonitorConflict(error)) {
          setConflict(true)
        }
      }
      return false
    } finally {
      if (mounted.current) {
        operation.current = false
        setBusy(false)
      }
    }
  }
  const reload = (): void => {
    void run(async () => {
      const next = await api.getState()
      if (mounted.current) {
        setConfig(next)
        setConflict(false)
      }
    })
  }
  const configure = async (enabled: boolean, rules: NetworkMonitorRule[]): Promise<boolean> => {
    if (!config || conflict || config.status !== 'ready') {
      return false
    }
    const expectedRevision = config.revision
    return run(async () => {
      const next = await api.configure({ enabled, rules, expectedRevision })
      if (mounted.current) {
        setConfig(next)
      }
    })
  }
  const addRule = (rule: NetworkMonitorRule): Promise<boolean> =>
    config ? configure(config.enabled, [...config.rules, rule]) : Promise.resolve(false)
  const disabled = busy || !config || conflict || config.status !== 'ready'
  return (
    <>
      <SettingsSwitchRow
        label={t('settings.networkMonitor.enable', 'Enable network monitoring and rules')}
        description={t('settings.networkMonitor.defaultOff', 'Monitoring is off by default.')}
        checked={config?.enabled === true}
        disabled={disabled}
        onChange={() => {
          if (config) {
            void configure(!config.enabled, config.rules)
          }
        }}
      />
      <div className="space-y-2 pb-3 text-xs text-muted-foreground">
        <p>
          {t(
            'settings.networkMonitor.coverage',
            'Covers new HTTP(S) and WebSocket requests from the app HTTP client, desktop and embedded browser.'
          )}
        </p>
        <p>
          {t(
            'settings.networkMonitor.limits',
            'Existing connections, agent and terminal processes, and native sockets require separate enforcement.'
          )}
        </p>
        <p>
          {t(
            'settings.networkMonitor.logPrivacy',
            'Activity records domains, ports, protocols, sources and decisions. Request paths, query strings, headers and payloads are excluded.'
          )}
        </p>
      </div>
      {config?.status === 'unavailable' ? (
        <p role="status" className="pb-3 text-xs text-destructive">
          {t(
            'settings.networkMonitor.unavailable',
            'Network settings are unavailable on this host. Reload settings or reset the configuration.'
          )}
        </p>
      ) : null}
      {failure ? (
        <p role="alert" className="pb-3 text-xs text-destructive">
          {networkMonitorErrorText(failure, t)}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-end gap-2 pb-3">
        {busy ? <LoadingSpinner className="size-4" /> : null}
        {config?.status === 'unavailable' ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy || conflict}
            onClick={() => setResetRevision(config.revision)}
          >
            {t('settings.networkMonitor.reset', 'Reset network settings')}
          </Button>
        ) : null}
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={reload}>
          {t('settings.networkMonitor.reload', 'Reload settings')}
        </Button>
      </div>
      <NetworkMonitorRules
        rules={config?.rules ?? []}
        disabled={disabled}
        onAdd={addRule}
        onRemove={(index) => {
          if (config) {
            void configure(
              config.enabled,
              config.rules.filter((_, item) => index !== item)
            )
          }
        }}
      />
      <SettingsGroupSubsection
        title={t('settings.networkMonitor.activity', 'Recent network activity')}
        description={t(
          'settings.networkMonitor.activityDescription',
          'This host keeps up to 1,000 requests in memory until it exits. Refresh to load the latest 200.'
        )}
      >
        <div className="flex flex-wrap gap-2 pb-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => {
              void run(async () => {
                const next = await api.listActivity({ limit: 200 })
                if (mounted.current) {
                  setActivity(next)
                }
              })
            }}
          >
            {t('settings.networkMonitor.refresh', 'Refresh activity')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy || !activity?.entries.length}
            onClick={() => {
              void run(async () => {
                const next = await api.clearActivity()
                if (mounted.current) {
                  setActivity({ ...next, entries: [] })
                }
              })
            }}
          >
            {t('settings.networkMonitor.clear', 'Clear activity')}
          </Button>
        </div>
        {activity?.entries.length ? (
          <NetworkMonitorActivityTable
            entries={activity.entries}
            rules={config?.rules ?? []}
            disabled={disabled}
            onBlock={(domain) => void addRule({ domain, includeSubdomains: false })}
          />
        ) : (
          <p className="pb-3 text-xs text-muted-foreground">
            {activity
              ? t('settings.networkMonitor.noActivity', 'No recent requests are recorded.')
              : t(
                  'settings.networkMonitor.loadActivity',
                  'Refresh activity to load recent requests.'
                )}
          </p>
        )}
      </SettingsGroupSubsection>
      <NetworkMonitorResetDialog
        open={resetRevision !== null}
        onClose={() => setResetRevision(null)}
        onConfirm={() => {
          if (resetRevision === null) {
            return
          }
          const expectedRevision = resetRevision
          setResetRevision(null)
          void run(async () => {
            const next = await api.configure({ enabled: false, rules: [], expectedRevision })
            if (mounted.current) {
              setConfig(next)
              setConflict(false)
            }
          })
        }}
      />
    </>
  )
}
