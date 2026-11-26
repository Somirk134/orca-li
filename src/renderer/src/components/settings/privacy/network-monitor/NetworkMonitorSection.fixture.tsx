import { useState } from 'react'
import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { useAppStore } from '@/store'
import { Button } from '@/components/ui/button'
import { RUNTIME_PROTOCOL_VERSION } from '../../../../../../shared/remote-runtime/protocol/protocol-version'
import type { NetworkMonitorState } from '../../../../../../shared/network-monitor/network-monitor-types'
import {
  LOCAL_SETTINGS_HOST_SCOPE,
  type SettingsHostScope
} from '../../host-scope/settings-host-scope'
import { NetworkMonitorSection } from './NetworkMonitorSection'
import { activity, initialState } from './network-monitor-fixture-data'

function setup(): void {
  let state = { ...initialState, rules: [...initialState.rules] }
  let entries = [...activity]
  let generation = 0
  let epoch = 'first-epoch'
  window.api.networkMonitor = {
    getState: async () => state,
    configure: async (input) => {
      if (input.expectedRevision !== state.revision) {
        throw new Error('Network monitoring settings changed. Reload them and try again.')
      }
      await new Promise((resolve) => setTimeout(resolve, 150))
      state = {
        ...state,
        enabled: input.enabled,
        rules: input.rules,
        revision: `revision-${++generation}`,
        status: 'ready'
      }
      return state
    },
    listActivity: async (input) => {
      if (input?.limit !== 200) {
        throw new Error('The activity view must request 200 entries')
      }
      return { entries, epoch }
    },
    clearActivity: async () => {
      entries = []
      epoch = 'cleared-epoch'
      return { epoch }
    }
  }
}

function Preview(): React.JSX.Element {
  return (
    <div className="settings-view-shell p-8">
      <NetworkMonitorSection hostScope={LOCAL_SETTINGS_HOST_SCOPE} />
    </div>
  )
}

async function waitFor(predicate: () => boolean): Promise<void> {
  for (let count = 0; count < 120; count++) {
    if (predicate()) {
      return
    }
    await new Promise(requestAnimationFrame)
  }
  throw new Error('Network monitor fixture did not reach its expected state')
}

function button(frame: HTMLElement, label: string): HTMLButtonElement {
  const found = Array.from(frame.querySelectorAll('button')).find(
    (entry) => entry.textContent === label
  )
  if (!found) {
    throw new Error(`Missing button ${label}`)
  }
  return found
}

async function ready(frame: HTMLElement): Promise<void> {
  await waitFor(() => frame.querySelector<HTMLButtonElement>('[role="switch"]')?.disabled === false)
}

async function refresh(frame: HTMLElement): Promise<void> {
  await ready(frame)
  button(frame, 'Refresh activity').click()
  await waitFor(() => frame.querySelector('tbody') !== null)
}

export const configured = defineFixture({
  width: 820,
  setup,
  render: () => <Preview />,
  interact: refresh
})

export const narrow = defineFixture({
  width: 390,
  setup,
  render: () => <Preview />,
  interact: refresh
})

export const operations = defineFixture({
  width: 820,
  setup,
  render: () => <Preview />,
  interact: async (frame) => {
    await ready(frame)
    const toggle = frame.querySelector<HTMLButtonElement>('[role="switch"]')
    toggle?.click()
    await waitFor(() => toggle?.getAttribute('aria-checked') === 'true' && !toggle.disabled)
    const input = frame.querySelector<HTMLInputElement>('input[placeholder="example.com"]')
    if (!input) {
      throw new Error('Missing domain field')
    }
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
      input,
      'metrics.example.com'
    )
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await waitFor(() => !button(frame, 'Add rule').disabled)
    button(frame, 'Add rule').click()
    await waitFor(() => frame.querySelector('[aria-label="Remove metrics.example.com"]') !== null)
    await ready(frame)
    frame.querySelector<HTMLButtonElement>('[aria-label="Remove metrics.example.com"]')?.click()
    await waitFor(() => frame.querySelector('[aria-label="Remove metrics.example.com"]') === null)
    await refresh(frame)
    const row = Array.from(frame.querySelectorAll('tbody tr')).find((item) =>
      item.textContent?.includes('api.example.com')
    )
    row?.querySelector<HTMLButtonElement>('button')?.click()
    await waitFor(() => frame.querySelector('[aria-label="Remove api.example.com"]') !== null)
    await ready(frame)
    button(frame, 'Clear activity').click()
    await waitFor(() => frame.textContent?.includes('No recent requests are recorded.') === true)
  }
})

export const conflict = defineFixture({
  width: 390,
  setup: () => {
    setup()
    window.api.networkMonitor.configure = async () => {
      throw new Error(
        "Error invoking remote method 'networkMonitor.configure': Error: Network monitoring settings changed. Reload them and try again."
      )
    }
  },
  render: () => <Preview />,
  interact: async (frame) => {
    await ready(frame)
    frame.querySelector<HTMLButtonElement>('[role="switch"]')?.click()
    await waitFor(() => frame.querySelector('[role="alert"]') !== null)
    if (
      frame.querySelector('[role="alert"]')?.textContent !==
      'Network monitoring settings changed. Reload them and try again.'
    ) {
      throw new Error('Revision conflicts must show the safe localized error')
    }
    if (!frame.querySelector<HTMLButtonElement>('[role="switch"]')?.disabled) {
      throw new Error('Stale configuration must be disabled until explicit reload')
    }
    button(frame, 'Reload settings').click()
    await ready(frame)
    if (frame.querySelector('[role="alert"]')) {
      throw new Error('Reload must clear the conflict')
    }
  }
})

export const unavailable = defineFixture({
  width: 390,
  setup: () => {
    setup()
    window.api.networkMonitor.getState = async () => ({
      ...initialState,
      rules: [],
      status: 'unavailable'
    })
  },
  render: () => <Preview />,
  interact: async (frame) => {
    await waitFor(() => frame.querySelector('[role="status"]') !== null)
    if (!frame.querySelector<HTMLButtonElement>('[role="switch"]')?.disabled) {
      throw new Error('Unavailable settings must not show an enabled control')
    }
  }
})

export const processUnavailable = defineFixture({
  width: 390,
  setup: () => {
    setup()
    window.api.networkMonitor.getState = async () => ({
      ...initialState,
      processProxy: 'unavailable'
    })
  },
  render: () => <Preview />,
  interact: ready
})

export const legacyHost = defineFixture({
  width: 390,
  setup: () => {
    setup()
    window.api.networkMonitor.getState = async () => ({
      ...initialState,
      processProxy: undefined
    })
  },
  render: () => <Preview />,
  interact: ready
})

export const processSyncFailure = defineFixture({
  width: 390,
  setup: () => {
    setup()
    window.api.networkMonitor.configure = async () => {
      throw new Error(
        'Network settings were saved, but the process proxy could not be synchronized. Reload settings and try again.'
      )
    }
  },
  render: () => <Preview />,
  interact: async (frame) => {
    await ready(frame)
    frame.querySelector<HTMLButtonElement>('[role="switch"]')?.click()
    await waitFor(() => frame.querySelector('[role="alert"]') !== null)
    if (!frame.querySelector<HTMLButtonElement>('[role="switch"]')?.disabled) {
      throw new Error('An unsynchronized save must require a configuration reload')
    }
    button(frame, 'Reload settings').click()
    await ready(frame)
  }
})

export const resetConfirmation = defineFixture({
  width: 390,
  setup: () => {
    setup()
    window.api.networkMonitor.getState = async () => ({
      ...initialState,
      rules: [],
      status: 'unavailable'
    })
  },
  render: () => <Preview />,
  interact: async (frame) => {
    await waitFor(() => frame.querySelector('[role="status"]') !== null)
    button(frame, 'Reset network settings').click()
    await waitFor(() => document.querySelector('[role="dialog"]') !== null)
  }
})

export const repaired = defineFixture({
  width: 390,
  setup: () => {
    setup()
    window.api.networkMonitor.getState = async () => ({
      ...initialState,
      rules: [],
      status: 'unavailable'
    })
    const configure = window.api.networkMonitor.configure
    window.api.networkMonitor.configure = async (input) => {
      if (input.enabled || input.rules.length || input.expectedRevision !== initialState.revision) {
        throw new Error('Repair must replace the captured configuration with disabled empty rules')
      }
      return configure(input)
    }
  },
  render: () => <Preview />,
  interact: async (frame) => {
    await waitFor(() => frame.querySelector('[role="status"]') !== null)
    button(frame, 'Reset network settings').click()
    await waitFor(() => document.querySelector('[role="dialog"]') !== null)
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')
    if (!dialog) {
      throw new Error('Repair must require explicit confirmation')
    }
    button(dialog, 'Reset network settings').click()
    await ready(frame)
    if (
      frame.querySelector<HTMLButtonElement>('[role="switch"]')?.getAttribute('aria-checked') !==
      'false'
    ) {
      throw new Error('Repaired configuration must leave monitoring off')
    }
    if (frame.querySelector('[aria-label^="Remove "]')) {
      throw new Error('Repair must clear rules')
    }
  }
})

const environment = {
  id: 'network-host',
  name: 'Development server',
  createdAt: 1,
  updatedAt: 1,
  pairingRevision: 2,
  runtimeId: 'network-runtime',
  lastUsedAt: null,
  endpoints: [],
  preferredEndpointId: ''
}

function setupRemote(): void {
  useAppStore.getState().setRuntimeEnvironments([environment])
  window.api.runtimeEnvironments.call = async ({ method, selector }) => {
    if (selector !== environment.id) {
      throw new Error('Wrong network settings owner')
    }
    return {
      id: method,
      ok: true,
      result:
        method === 'status.get'
          ? { runtimeProtocolVersion: RUNTIME_PROTOCOL_VERSION }
          : {
              ...initialState,
              rules: [{ domain: 'remote.example.com', includeSubdomains: false }]
            },
      _meta: { runtimeId: 'network-runtime' }
    }
  }
}

let releaseLocal: (state: NetworkMonitorState) => void = () => undefined

function SwitchingPreview(): React.JSX.Element {
  const [scope, setScope] = useState<SettingsHostScope>(LOCAL_SETTINGS_HOST_SCOPE)
  return (
    <div className="settings-view-shell space-y-4 p-8">
      <Button
        onClick={() =>
          setScope({
            target: { kind: 'environment', environmentId: environment.id },
            available: true
          })
        }
      >
        Select remote host
      </Button>
      <NetworkMonitorSection hostScope={scope} />
    </div>
  )
}

export const switchedHost = defineFixture({
  width: 820,
  setup: () => {
    setup()
    setupRemote()
    window.api.networkMonitor.getState = () =>
      new Promise((resolve) => {
        releaseLocal = resolve
      })
  },
  render: () => <SwitchingPreview />,
  interact: async (frame) => {
    await new Promise(requestAnimationFrame)
    button(frame, 'Select remote host').click()
    await waitFor(() => frame.querySelector('[aria-label="Remove remote.example.com"]') !== null)
    releaseLocal(initialState)
    await new Promise(requestAnimationFrame)
    if (frame.textContent?.includes('telemetry.example.com')) {
      throw new Error('Late local settings must not replace the selected remote host')
    }
    if (!frame.textContent?.includes('These rules apply on Development server.')) {
      throw new Error('Remote rule ownership must be visible')
    }
  }
})

export const pairedHost = defineFixture({
  width: 390,
  setup: () => {
    Reflect.set(window, '__ORCA_WEB_CLIENT__', true)
    setupRemote()
    window.api.networkMonitor.getState = async () => {
      throw new Error('Web settings must call the paired host directly')
    }
  },
  render: () => <Preview />,
  interact: async (frame) => {
    await ready(frame)
    if (!frame.querySelector('[aria-label="Remove remote.example.com"]')) {
      throw new Error('Web settings must load the paired host configuration')
    }
  }
})
