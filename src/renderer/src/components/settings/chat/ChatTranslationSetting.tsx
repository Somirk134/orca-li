import { useEffect, useId, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import type {
  ChatTranslationApi,
  ChatTranslationConfig
} from '../../../../../shared/chat-translation/chat-translation-types'
import { useAppStore } from '@/store'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { SettingsGroup, SettingsGroupSubsection } from '../section-layout/SettingsGroup'
import {
  SettingsRow,
  SettingsSegmentedControl,
  SettingsSwitchRow
} from '../form-controls/SettingsFormControls'
import { matchesSettingsSearch } from '../search/settings-search'
import { getChatTranslationSearchEntry } from './chat-translation-search'
import { chatTranslationErrorText } from '../../native-chat/translation/chat-translation-error-text'
import { createHostChatTranslationSettingsApi } from './chat-translation-service-api'

export function ChatTranslationSetting({
  settings,
  updateSettings,
  forceVisible = false
}: {
  settings: GlobalSettings
  updateSettings: (patch: Partial<GlobalSettings>) => void | Promise<void>
  forceVisible?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const query = useAppStore((state) => state.settingsSearchQuery)
  const environment = useAppStore((state) => state.runtimeEnvironments[0])
  const webClient = isWebClientLocation()
  const environmentId = webClient ? environment?.id : undefined
  const pairingRevision = webClient
    ? (environment?.pairingRevision ?? environment?.createdAt)
    : undefined
  const api = useMemo(
    () =>
      !webClient
        ? window.api.chatTranslation
        : environmentId && pairingRevision !== undefined
          ? createHostChatTranslationSettingsApi({ environmentId, pairingRevision })
          : null,
    [environmentId, pairingRevision, webClient]
  )
  const entry = getChatTranslationSearchEntry(t)
  if (!forceVisible && !matchesSettingsSearch(query, [entry])) {
    return null
  }
  const enabled = settings.nativeChatTranslationEnabled === true
  return (
    <SettingsGroup id={entry.targetSectionId} title={entry.title}>
      <SettingsSwitchRow
        label={t('components.settings.chatTranslation.enable', 'Enable bilingual chat')}
        description={entry.description}
        checked={enabled}
        onChange={() => void updateSettings({ nativeChatTranslationEnabled: !enabled })}
      />
      <SettingsRow
        label={t(
          'components.settings.chatTranslation.targetLanguage',
          'Message translation language'
        )}
        description={t(
          'components.settings.chatTranslation.clientPreferences',
          'Bilingual chat and message language are saved for this client.'
        )}
        control={
          <SettingsSegmentedControl
            value={settings.nativeChatTranslationTargetLanguage ?? 'zh'}
            onChange={(value) =>
              void updateSettings({ nativeChatTranslationTargetLanguage: value })
            }
            ariaLabel={t(
              'components.settings.chatTranslation.targetLanguage',
              'Message translation language'
            )}
            options={[
              { value: 'zh', label: t('components.settings.chatTranslation.chinese', 'Chinese') },
              { value: 'en', label: t('components.settings.chatTranslation.english', 'English') }
            ]}
          />
        }
      />
      <SettingsGroupSubsection
        title={t('components.settings.chatTranslation.serviceTitle', 'Translation service')}
        description={
          !api
            ? t(
                'components.settings.chatTranslation.pairHost',
                'Pair this browser with an Orca server to configure its translation service.'
              )
            : webClient
              ? t(
                  'components.settings.chatTranslation.hostService',
                  'This browser uses the translation service on {{host}}. Changing it requires account administration permission on that host.',
                  { host: environment?.name ?? '' }
                )
              : t(
                  'components.settings.chatTranslation.localService',
                  'This desktop uses the translation service saved in this local profile.'
                )
        }
      >
        {api ? (
          <ChatTranslationServiceForm
            key={JSON.stringify([environmentId, pairingRevision])}
            api={api}
          />
        ) : null}
      </SettingsGroupSubsection>
    </SettingsGroup>
  )
}

function ChatTranslationServiceForm({
  api
}: {
  api: Pick<ChatTranslationApi, 'getConfig' | 'configure'>
}): React.JSX.Element {
  const t = useTranslate()
  const id = useId()
  const [config, setConfig] = useState<ChatTranslationConfig | null>(null)
  const [endpoint, setEndpoint] = useState('')
  const [model, setModel] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  useEffect(() => {
    let current = true
    void api
      .getConfig()
      .then((value) => {
        if (!current) {
          return
        }
        setConfig(value)
        setEndpoint(value.endpoint)
        setModel(value.model)
      })
      .catch((error) => {
        if (current) {
          setFailure(error)
        }
      })
      .finally(() => {
        if (current) {
          setLoading(false)
        }
      })
    return () => {
      current = false
    }
  }, [api])
  const save = async (clearKey = false): Promise<void> => {
    if (saving || loading) {
      return
    }
    setSaving(true)
    setFailure(null)
    setSaved(false)
    await Promise.resolve()
      .then(() =>
        api.configure({
          endpoint: endpoint.trim(),
          model: model.trim(),
          ...(clearKey ? { apiKey: '' } : apiKey ? { apiKey } : {})
        })
      )
      .then((value) => {
        setConfig(value)
        setEndpoint(value.endpoint)
        setModel(value.model)
        setApiKey('')
        setSaved(true)
      })
      .catch((error: unknown) => setFailure(error))
      .finally(() => setSaving(false))
  }
  const edit = (): void => {
    setSaved(false)
    setFailure(null)
  }
  return (
    <>
      <SettingsRow
        label={t('components.settings.chatTranslation.endpoint', 'Completion URL')}
        htmlFor={`${id}-endpoint`}
        description={t(
          'components.settings.chatTranslation.endpointDescription',
          'Full OpenAI-compatible chat completion URL, including /chat/completions.'
        )}
        control={
          <Input
            id={`${id}-endpoint`}
            value={endpoint}
            type="url"
            autoComplete="off"
            spellCheck={false}
            disabled={loading || saving}
            onChange={(event) => {
              setEndpoint(event.target.value)
              edit()
            }}
          />
        }
      />
      <SettingsRow
        label={t('components.settings.chatTranslation.model', 'Model')}
        htmlFor={`${id}-model`}
        control={
          <Input
            id={`${id}-model`}
            value={model}
            autoComplete="off"
            spellCheck={false}
            disabled={loading || saving}
            onChange={(event) => {
              setModel(event.target.value)
              edit()
            }}
          />
        }
      />
      <SettingsRow
        label={t('components.settings.chatTranslation.apiKey', 'API key')}
        htmlFor={`${id}-key`}
        description={
          config?.hasApiKey
            ? t(
                'components.settings.chatTranslation.keySaved',
                'A key is saved. Leave this field empty to keep it.'
              )
            : t(
                'components.settings.chatTranslation.keyOptional',
                'Optional for services that do not require authentication.'
              )
        }
        control={
          <Input
            id={`${id}-key`}
            type="password"
            value={apiKey}
            autoComplete="new-password"
            disabled={loading || saving}
            onChange={(event) => {
              setApiKey(event.target.value)
              edit()
            }}
          />
        }
      />
      <div className="space-y-3 py-3">
        <p className="text-xs text-muted-foreground">
          {t(
            'components.settings.chatTranslation.privacy',
            'Translation runs only when you choose it. The selected text is sent to this service. Review outgoing English before sending it to an agent.'
          )}
        </p>
        {failure ? (
          <p role="alert" className="text-xs text-destructive">
            {chatTranslationErrorText(
              failure,
              t,
              t(
                'components.settings.chatTranslation.failed',
                'Could not load or save the translation service. Check the URL and model, then try again.'
              )
            )}
          </p>
        ) : null}
        {saved ? (
          <p role="status" className="text-xs text-muted-foreground">
            {t('components.settings.chatTranslation.saved', 'Translation service saved.')}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          {config?.hasApiKey ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={loading || saving}
              onClick={() => void save(true)}
            >
              {t('components.settings.chatTranslation.removeKey', 'Remove saved key')}
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            disabled={loading || saving || !endpoint.trim() || !model.trim()}
            onClick={() => void save()}
          >
            {loading || saving ? <LoadingSpinner className="size-4" /> : null}
            {t('components.settings.chatTranslation.save', 'Save translation service')}
          </Button>
        </div>
      </div>
    </>
  )
}
