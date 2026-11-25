import { afterEach, beforeEach, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Automation } from '../../../../shared/automations/automation-definition'
import type { AutomationRun } from '../../../../shared/automations/history/automation-run'
import { getDefaultPersistedState } from '../../../../shared/orca-profiles/constants'
import {
  AutomationCreate,
  AutomationUpdateFields
} from '../../../../shared/rpc-contract/automations/automation-params'
import { normalizeProfileProjectState } from '../../../orca-profiles/project-transfer/profile-project-state-file'
import {
  closeTestStores,
  createStore,
  dataFile,
  makeRepo,
  readPersistedState,
  readPersistedStateJson,
  testState,
  writeDataFile,
  writePersistedStateJson
} from '../../persistence-test-harness'

beforeEach(() => {
  testState.dir = mkdtempSync(join(tmpdir(), 'orca-retired-background-bots-'))
})

afterEach(async () => {
  await closeTestStores()
  rmSync(testState.dir, { recursive: true, force: true })
})

const ordinary: Automation = {
  id: 'ordinary',
  name: 'Daily report',
  prompt: 'Report changes',
  precheck: null,
  agentId: 'claude',
  projectId: 'r1',
  executionTargetType: 'local',
  executionTargetId: 'local',
  schedulerOwner: 'local_host_service',
  workspaceMode: 'existing',
  workspaceId: 'r1::/repo/workspace',
  baseBranch: null,
  reuseSession: false,
  timezone: 'UTC',
  timezoneExplicit: true,
  rrule: 'FREQ=DAILY;BYHOUR=9;BYMINUTE=0',
  dtstart: Date.UTC(2026, 10, 1, 9),
  enabled: true,
  nextRunAt: Date.UTC(2026, 10, 26, 9),
  missedRunPolicy: 'run_once_within_grace',
  missedRunGraceMinutes: 720,
  createdAt: 1,
  updatedAt: 1
}

const retiredTasks = [
  { ...ordinary, id: 'bot-task', bot: { botId: 'retired' }, futureField: { keep: true } },
  { ...ordinary, id: 'event-task', on: [{ source: 'github', event: 'comment' }] },
  { ...ordinary, id: 'wait-task', once: { by: 123 }, waitInCallerChat: true }
]

const botFields = {
  bots: [{ id: 'retired', name: 'Helper', configuration: { unknownToCurrentBuild: true } }],
  botsNewerAgents: ['custom-agent'],
  botOrder: ['retired'],
  botsPermissionDefaultMigrated: true
}

const run: AutomationRun = {
  id: 'event-run',
  automationId: 'event-task',
  runContext: null,
  sourceContext: null,
  title: 'Earlier event',
  scheduledFor: 123,
  status: 'completed',
  trigger: 'event',
  workspaceId: ordinary.workspaceId,
  sessionKind: 'chat',
  chatSessionId: 'history-session',
  terminalSessionId: null,
  terminalPaneKey: null,
  terminalPtyId: null,
  outputSnapshot: null,
  precheckResult: null,
  usage: null,
  error: null,
  startedAt: 123,
  dispatchedAt: 123,
  createdAt: 123,
  runNumber: 1,
  event: {
    triggerId: 'github-comment',
    source: 'github',
    event: 'comment',
    key: 'event-123',
    occurredAt: 123
  }
}

it('archives complete retired definitions before scheduling and preserves them across SQLite reopen', async () => {
  const priorArchive = { profileStates: [{ bots: ['previous'] }], automations: [{ id: 'earlier' }] }
  writeDataFile({
    ...getDefaultPersistedState(testState.dir),
    repos: [makeRepo()],
    ...botFields,
    automations: [ordinary, ...retiredTasks],
    automationRuns: [run],
    retiredBackgroundBotState: priorArchive
  })

  const store = createStore()
  expect(store.listAutomations().map(({ id, enabled }) => ({ id, enabled }))).toEqual([
    { id: 'ordinary', enabled: true }
  ])
  expect(store.listAutomationRuns()).toEqual([run])
  store.flush()
  await closeTestStores()

  const saved = readPersistedState()
  const expectedArchive = {
    profileStates: [...priorArchive.profileStates, botFields],
    automations: [...priorArchive.automations, ...retiredTasks]
  }
  expect(saved.retiredBackgroundBotState).toEqual(expectedArchive)
  for (const key of Object.keys(botFields)) {
    expect(Object.hasOwn(saved, key)).toBe(false)
  }

  const reopened = createStore()
  expect(reopened.listAutomations().map(({ id }) => id)).toEqual(['ordinary'])
  expect(reopened.listAutomationRuns()).toEqual([run])
  reopened.flush()
  await closeTestStores()
  expect(readPersistedState().retiredBackgroundBotState).toEqual(expectedArchive)
})

it('archives the same raw definitions when an inactive profile is normalized for transfer', () => {
  const normalized = normalizeProfileProjectState({
    ...getDefaultPersistedState(testState.dir),
    ...botFields,
    automations: [ordinary, ...retiredTasks]
  })
  expect(normalized.automations).toEqual([ordinary])
  expect(normalized.retiredBackgroundBotState).toEqual({
    profileStates: [botFields],
    automations: retiredTasks
  })
})

it('refuses a malformed existing archive without replacing the stored profile', () => {
  writeDataFile({
    ...getDefaultPersistedState(testState.dir),
    ...botFields,
    automations: retiredTasks,
    retiredBackgroundBotState: { automations: 'corrupt' }
  })
  writePersistedStateJson(dataFile(), readPersistedStateJson())
  const before = readPersistedStateJson()
  expect(() => createStore()).toThrow('Failed to load imported profile state')
  expect(readPersistedStateJson()).toBe(before)
})

it('rejects retired execution targets through RPC while accepting ordinary schedules', () => {
  const schedule = {
    name: 'Daily report',
    prompt: 'Report changes',
    agentId: 'claude',
    rrule: '30 9 * * *',
    dtstart: 0
  }
  const retiredInputs = [
    { bot: { botId: 'retired' } },
    { on: [] },
    { once: {} },
    { runsInDefault: true },
    { waitInCallerChat: true }
  ]
  for (const schema of [AutomationCreate, AutomationUpdateFields]) {
    expect(schema.safeParse(schedule).success).toBe(true)
    for (const input of retiredInputs) {
      expect(schema.safeParse({ ...schedule, ...input }).success).toBe(false)
    }
  }
})
