import { defineFixture } from '../../../component-fixtures/component-fixture'
import { useAppStore } from '@/store'
import { ChatTranslationSetting } from './ChatTranslationSetting'
import { RUNTIME_PROTOCOL_VERSION } from '../../../../../shared/remote-runtime/protocol/protocol-version'

function Preview(): React.JSX.Element | null {
  const settings = useAppStore((state) => state.settings)
  const updateSettings = useAppStore((state) => state.updateSettings)
  return settings ? (
    <div className="settings-view-shell p-8">
      <ChatTranslationSetting settings={settings} updateSettings={updateSettings} />
    </div>
  ) : null
}
function setup(): void {
  window.api.chatTranslation.getConfig = async () => ({
    endpoint: 'https://translate.example/v1/chat/completions',
    model: 'translation-model',
    hasApiKey: true
  })
  window.api.chatTranslation.configure = async (input) => {
    if ('apiKey' in input && input.apiKey !== '') {
      throw new Error('Saved key must not be read or resent')
    }
    return { endpoint: input.endpoint, model: input.model, hasApiKey: input.apiKey !== '' }
  }
}
export const configured = defineFixture({ width: 820, setup, render: () => <Preview /> })
export const narrow = defineFixture({ width: 390, setup, render: () => <Preview /> })
export const pairedHost = defineFixture({
  width: 390,
  setup: () => {
    Reflect.set(window, '__ORCA_WEB_CLIENT__', true)
    useAppStore.getState().setRuntimeEnvironments([
      {
        id: 'translation-host',
        name: 'Development server',
        createdAt: 1,
        updatedAt: 1,
        pairingRevision: 2,
        runtimeId: 'translation-runtime',
        lastUsedAt: null,
        endpoints: [],
        preferredEndpointId: ''
      }
    ])
    window.api.runtimeEnvironments.call = async ({ method }) => ({
      id: method,
      ok: true,
      result:
        method === 'status.get'
          ? { runtimeProtocolVersion: RUNTIME_PROTOCOL_VERSION }
          : {
              endpoint: 'https://translate.example/v1/chat/completions',
              model: 'translation-model',
              hasApiKey: true
            },
      _meta: { runtimeId: 'translation-runtime' }
    })
  },
  render: () => <Preview />
})
export const saved = defineFixture({
  width: 820,
  setup,
  render: () => <Preview />,
  interact: async (frame) => {
    await new Promise(requestAnimationFrame)
    Array.from(frame.querySelectorAll('button'))
      .find((button) => button.textContent === 'Save translation service')
      ?.click()
    await new Promise(requestAnimationFrame)
    if (!frame.querySelector('[role="status"]')) {
      throw new Error('Translation settings were not saved')
    }
  }
})
export const keyOrigin = defineFixture({
  width: 390,
  setup: () => {
    setup()
    window.api.chatTranslation.configure = async () => {
      throw new Error(
        "Error invoking remote method 'chatTranslation.configure': Error: Enter or clear the API key when changing translation servers."
      )
    }
  },
  render: () => <Preview />,
  interact: async (frame) => {
    await new Promise(requestAnimationFrame)
    Array.from(frame.querySelectorAll('button'))
      .find((button) => button.textContent === 'Save translation service')
      ?.click()
    await new Promise(requestAnimationFrame)
    if (
      frame.querySelector('[role="alert"]')?.textContent !==
      'Enter or clear the API key when changing translation servers.'
    ) {
      throw new Error('Safe backend errors must be shown without the Electron wrapper')
    }
  }
})
