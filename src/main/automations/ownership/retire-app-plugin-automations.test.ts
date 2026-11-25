import { afterEach, beforeEach, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Automation } from '../../../shared/automations/automation-definition'
import { getDefaultPersistedState } from '../../../shared/orca-profiles/constants'
import {
  closeTestStores,
  createStore,
  makeRepo,
  readPersistedState,
  testState,
  writeDataFile
} from '../../persistence/persistence-test-harness'

beforeEach(() => {
  testState.dir = mkdtempSync(join(tmpdir(), 'orca-retired-plugin-automations-'))
})

afterEach(async () => {
  await closeTestStores()
  rmSync(testState.dir, { recursive: true, force: true })
})

it('persists retired ownership before scheduling and preserves a later manual resume', async () => {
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
  writeDataFile({
    ...getDefaultPersistedState(testState.dir),
    repos: [makeRepo()],
    automations: [
      ordinary,
      {
        ...ordinary,
        id: 'from-plugin',
        createdBy: { kind: 'plugin', pluginKey: 'acme.reports', name: 'Reports' }
      }
    ]
  })

  const loaded = createStore()
  const retired = loaded.listAutomations().find(({ id }) => id === 'from-plugin')!
  expect(retired.enabled).toBe(false)
  expect(retired.createdBy).toEqual({
    kind: 'plugin',
    pluginKey: 'acme.reports',
    name: 'Reports',
    endedAt: expect.any(Number)
  })
  expect(loaded.listAutomations().find(({ id }) => id === 'ordinary')?.enabled).toBe(true)
  loaded.flush()
  await closeTestStores()
  expect(
    readPersistedState().automations.find(({ id }) => id === 'from-plugin')?.createdBy
  ).toEqual(retired.createdBy)

  const reopened = createStore()
  expect(reopened.listAutomations().find(({ id }) => id === 'from-plugin')?.enabled).toBe(false)
  reopened.updateAutomation('from-plugin', { enabled: true })
  reopened.flush()
  await closeTestStores()
  const resumed = createStore()
    .listAutomations()
    .find(({ id }) => id === 'from-plugin')!
  expect(resumed.enabled).toBe(true)
  expect(resumed.createdBy).toEqual(retired.createdBy)
})
