import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { NativeChatMessage } from '../../../../../shared/native-chat/native-chat-types'
import { makeAutomation, makeRun } from '../../automations/automations-page-fixtures'
import { NativeChatAutomationSavedRow } from './NativeChatAutomationSavedRow'
import { NativeChatVisualOwnerContext } from '../media/visuals/native-chat-visual-owner'
import {
  NativeChatDisclosureContext,
  useNativeChatDisclosures
} from '../messages/disclosure/native-chat-disclosure-store'

type Saved = NonNullable<NativeChatMessage['automationSaved']>

const DAILY = { dtstart: 0, rrule: 'FREQ=DAILY;BYHOUR=8;BYMINUTE=30' }

const triage: Saved = {
  change: 'created',
  automation: {
    id: 'auto-triage',
    name: 'Project audit',
    enabled: true,
    nextRunAt: 0,
    updatedAt: 0,
    ...DAILY,
    workspaceId: null
  }
}

const digest: Saved = {
  change: 'created',
  automation: {
    id: 'auto-digest',
    name: 'Morning digest',
    enabled: true,
    nextRunAt: 0,
    updatedAt: 0,
    ...DAILY,
    workspaceId: null
  }
}

const minutesAgo = (minutes: number): number => Date.now() - minutes * 60_000

/** The host's answers: the triage automation with two runs, the digest with none, a deleted one missing. */
function stubHost(): void {
  const records = {
    'auto-triage': makeAutomation({
      id: 'auto-triage',
      name: 'Project audit',
      prompt: 'Review project changes and summarize findings.',
      agentId: 'claude',
      ...DAILY
    }),
    'auto-digest': makeAutomation({
      id: 'auto-digest',
      name: 'Morning digest',
      prompt: 'Summarize overnight project changes and open PRs.',
      agentId: 'claude',
      ...DAILY
    })
  }
  const runs = {
    'auto-triage': [
      makeRun({
        id: 'r1',
        automationId: 'auto-triage',
        title: 'Dependency audit',
        createdAt: minutesAgo(2)
      }),
      makeRun({
        id: 'r2',
        automationId: 'auto-triage',
        title: 'Change review',
        createdAt: minutesAgo(60)
      })
    ],
    'auto-digest': []
  }
  const runtime: unknown = window.api.runtime
  Reflect.set(window.api, 'runtime', {
    ...(typeof runtime === 'object' ? runtime : {}),
    call: async ({ method, params }: { method: string; params: Record<string, string> }) => {
      if (method === 'automation.show') {
        const automation = Object.entries(records).find(([id]) => id === params.id)?.[1]
        return automation
          ? { ok: true, result: { automation } }
          : { ok: false, error: { code: 'runtime_error', message: 'Automation not found.' } }
      }
      if (method === 'automation.runs') {
        return {
          ok: true,
          result: {
            runs: Object.entries(runs).find(([id]) => id === params.automationId)?.[1] ?? []
          }
        }
      }
      return { ok: false, error: { code: 'runtime_error', message: 'not in this fixture' } }
    }
  })
}

const OWNER = {
  target: { kind: 'local' },
  sessionId: 's1',
  worktreeId: 'folder:fw-1',
  tabId: 'tab-1'
} as const

function Chat({ cards }: { cards: Saved[] }): React.JSX.Element {
  const disclosures = useNativeChatDisclosures()
  return (
    <NativeChatVisualOwnerContext.Provider value={OWNER}>
      <NativeChatDisclosureContext.Provider value={disclosures}>
        <div className="flex flex-col gap-3 p-4">
          {cards.map((card) => (
            <NativeChatAutomationSavedRow
              key={card.automation.id}
              saved={card}
              timestamp={minutesAgo(3)}
              disclosureId={card.automation.id}
            />
          ))}
        </div>
      </NativeChatDisclosureContext.Provider>
    </NativeChatVisualOwnerContext.Provider>
  )
}

async function clickToggle(name: string): Promise<void> {
  const toggle = [...document.querySelectorAll('button[aria-expanded]')].find((button) =>
    button.textContent?.includes(name)
  )
  if (toggle instanceof HTMLElement) {
    toggle.click()
  }
  // Let the host's answer land before the shot.
  await new Promise((resolve) => setTimeout(resolve, 400))
}

export const collapsed = defineFixture({
  width: 640,
  setup: stubHost,
  render: () => <Chat cards={[triage]} />
})

export const expanded = defineFixture({
  width: 640,
  setup: stubHost,
  render: () => <Chat cards={[triage]} />,
  interact: () => clickToggle('Project audit')
})

export const expandedNarrow = defineFixture({
  width: 380,
  setup: stubHost,
  render: () => <Chat cards={[triage]} />,
  interact: () => clickToggle('Project audit')
})

export const secondCardOpen = defineFixture({
  width: 640,
  setup: stubHost,
  render: () => <Chat cards={[triage, digest]} />,
  interact: async () => {
    await clickToggle('Project audit')
    await clickToggle('Morning digest')
  }
})

export const deleted = defineFixture({
  width: 640,
  setup: stubHost,
  render: () => (
    <Chat
      cards={[
        { ...triage, automation: { ...triage.automation, id: 'auto-gone', name: 'Old triage' } }
      ]}
    />
  ),
  interact: () => clickToggle('Old triage')
})
