// @orca-isolated-worker -- Owns real journal workers and profile retirement.
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import type * as NodeOs from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, expect, it, vi } from 'vitest'
import {
  journalSqlReaderPath,
  journalSqlWorkerPath
} from '../../native-chat/agent-session-journal/journal-sql-worker-bundle.test-fixture'
import { withTestAgentSessionDatabase } from '../../runtime/agent-session/records/agent-session-record-store-persistence.test-fixture'
import {
  captureAgentSessionRecordStore,
  peekOpenedAgentSessionRecordStore,
  retireAgentSessionRecordStore
} from '../../runtime/agent-session/records/agent-session-record-store-slot'
import {
  applyPtyTranslationOperation,
  ensurePtyTranslationTable
} from '../../native-chat/translation/pty-translation-storage'
import {
  ptyTranslationContent,
  type PtyTranslationEntry
} from '../../native-chat/translation/pty-translation-evidence'
import { journalDomainDatabasePath } from '../../native-chat/agent-session-journal/database/journal-host-database'
import type * as WorkerEntryPath from '../../worker-threads/worker-thread-entry-path'

const state = vi.hoisted(() => ({ home: '', profile: '' }))
vi.mock('node:os', async (importOriginal) => ({
  ...(await importOriginal<typeof NodeOs>()),
  homedir: () => state.home
}))
vi.mock('../../orca-profiles/profile-storage-paths', () => ({
  getProfileUserDataPath: () => state.profile
}))
vi.mock('../../worker-threads/worker-thread-entry-path', async (importOriginal) => {
  const actual = await importOriginal<typeof WorkerEntryPath>()
  return {
    ...actual,
    resolveWorkerThreadEntryPath: (
      ...[layout, filename]: Parameters<typeof actual.resolveWorkerThreadEntryPath>
    ) =>
      filename === 'journal-sql-worker-entry.js'
        ? journalSqlWorkerPath()
        : filename === 'journal-sql-reader-entry.js'
          ? journalSqlReaderPath()
          : actual.resolveWorkerThreadEntryPath(layout, filename)
  }
})

state.home = realpathSync(mkdtempSync(join(tmpdir(), 'orca-delete-translation-')))
const { deleteHostAiVaultSession, deleteHostAiVaultSessionsPermanently } =
  await import('./host-session-delete')

function writeSession(name: string): string {
  const directory = join(state.home, '.claude', 'projects', '-folder')
  mkdirSync(directory, { recursive: true })
  const path = join(directory, `${name}.jsonl`)
  writeFileSync(path, '{}\n')
  return path
}

async function seed(profile: string, path: string): Promise<void> {
  const translation = { originalText: '检查代码', submittedText: 'Inspect the code' }
  const entry: PtyTranslationEntry = {
    token: 'ticket',
    owner: {
      scope: 'profile-host-file-session',
      agent: 'claude',
      sessionId: 'session',
      transcriptPath: path,
      paneKey: 'pane',
      workspaceId: 'folder',
      terminal: 'terminal',
      ptyId: 'pty',
      incarnation: 'process'
    },
    translation,
    content: ptyTranslationContent(translation.submittedText, []),
    boundary: null,
    createdAt: 10_000
  }
  await withTestAgentSessionDatabase(profile, (db) => {
    ensurePtyTranslationTable(db)
    applyPtyTranslationOperation(db, { action: 'prepare', entry })
  })
}

const remaining = (profile: string) =>
  withTestAgentSessionDatabase(profile, (db) =>
    db.prepare('SELECT translation_json FROM pty_chat_translations').all()
  )

afterEach(async () => {
  await retireAgentSessionRecordStore(async (opened) => opened?.journalDatabase.close())
})
afterAll(() => rmSync(state.home, { recursive: true, force: true }))

it('cleans an unopened journal through profile retirement without touching the replacement profile', async () => {
  const first = join(state.home, 'profile-first')
  const second = join(state.home, 'profile-second')
  const path = writeSession('profile-switch')
  await seed(first, path)
  await seed(second, path)
  state.profile = first
  expect(peekOpenedAgentSessionRecordStore()).toBeNull()
  let retirement: Promise<void> | undefined
  let closed = false
  const result = await deleteHostAiVaultSession(
    { agent: 'claude', filePath: path, executionHostId: 'local' },
    {
      removePath: async (removal) => {
        await rm(removal.path, { recursive: removal.kind === 'directory', force: true })
        state.profile = second
        retirement = retireAgentSessionRecordStore(async (opened) => {
          await opened?.journalDatabase.close()
          closed = true
        })
        const refused = captureAgentSessionRecordStore({
          stateDirectory: second,
          hostId: 'local',
          logger: { warn: () => {}, error: () => {} },
          legacySessionTabIds: [],
          onMaintenanceTick: () => {}
        })
        try {
          await expect(refused.opened).rejects.toThrow('retiring')
          expect(closed).toBe(false)
        } finally {
          refused.release()
        }
      },
      invalidateBackgroundCache: async () => {}
    }
  )
  expect(result).toEqual({ outcome: 'deleted' })
  await retirement
  expect(closed).toBe(true)
  expect(existsSync(path)).toBe(false)
  expect(await remaining(first)).toEqual([])
  expect(await remaining(second)).toHaveLength(1)
})

it('reports cleanup failure after removal and durably retries an already-missing transcript', async () => {
  state.profile = join(state.home, 'profile-retry')
  const path = writeSession('retry')
  await seed(state.profile, path)
  await withTestAgentSessionDatabase(state.profile, (db) => {
    db.exec(
      "CREATE TRIGGER refuse_translation_delete BEFORE DELETE ON pty_chat_translations BEGIN SELECT RAISE(FAIL, 'temporary write failure'); END"
    )
  })
  const deps = {
    removePath: async (removal: { path: string; kind: 'file' | 'directory' }) =>
      rm(removal.path, { recursive: removal.kind === 'directory', force: true }),
    invalidateBackgroundCache: async () => {}
  }
  expect(
    await deleteHostAiVaultSession(
      { agent: 'claude', filePath: path, executionHostId: 'local' },
      deps
    )
  ).toEqual({
    outcome: 'failed',
    agent: 'claude',
    error: 'Session files were removed, but translation history cleanup failed. Retry deletion.'
  })
  expect(existsSync(path)).toBe(false)
  expect(await remaining(state.profile)).toHaveLength(1)
  await withTestAgentSessionDatabase(state.profile, (db) => {
    db.exec('DROP TRIGGER refuse_translation_delete')
  })
  expect(
    await deleteHostAiVaultSession(
      { agent: 'claude', filePath: path, executionHostId: 'local' },
      deps
    )
  ).toEqual({
    outcome: 'deleted'
  })
  expect(await remaining(state.profile)).toEqual([])
  await retireAgentSessionRecordStore(async (opened) => opened?.journalDatabase.close())
  state.profile = join(state.home, 'profile-without-journal')
  const plain = writeSession('without-journal')
  expect(
    await deleteHostAiVaultSessionsPermanently([{ agent: 'claude', filePath: plain }])
  ).toEqual({ deleted: 1, failed: 0, freedBytes: 3 })
  expect(existsSync(journalDomainDatabasePath(state.profile))).toBe(false)
})
