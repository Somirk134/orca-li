import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import Database from '../../sqlite/sync-database'
import type { AgentStatusIpcPayload } from '../../../shared/agent-status/contracts/agent-status-ipc-payload'
import {
  preparePtyTranslation,
  settlePtyTranslation,
  subscribePtyTranslationHistory,
  writePtyTranslation
} from './pty-translation-service'
import { applyPtyTranslationOperation, ensurePtyTranslationTable } from './pty-translation-storage'

it('persists the original before bytes and fences delayed writes, replays and another profile', async () => {
  const root = mkdtempSync(join(tmpdir(), 'orca-pty-owner-fence-'))
  const db = new Database(join(root, 'journal.sqlite'))
  const other = new Database(join(root, 'other-profile.sqlite'))
  try {
    ensurePtyTranslationTable(db)
    ensurePtyTranslationTable(other)
    const transcriptPath = join(root, 'session.jsonl')
    writeFileSync(
      transcriptPath,
      `${JSON.stringify({ type: 'event_msg', timestamp: '2026-01-01T00:00:00Z', payload: { type: 'user_message', message: 'Previous request' } })}\n`
    )
    const row: AgentStatusIpcPayload = {
      paneKey: 'pane',
      agentType: 'codex',
      state: 'waiting',
      prompt: '',
      receivedAt: 1,
      stateStartedAt: 1,
      connectionId: null,
      providerSession: { key: 'session_id', id: 'session', transcriptPath }
    }
    const recordStore = (database: Database.Database) => ({
      hostId: 'host',
      ptyTranslation: async (operation: Parameters<typeof applyPtyTranslationOperation>[1]) =>
        applyPtyTranslationOperation(database, operation)
    })
    const records = recordStore(db)
    let currentRecords = records
    let incarnation = 'process-1'
    let replaceBeforeWrite = false
    const bytes: string[] = []
    const runtime = {
      openAgentSessionRecordStore: async () => currentRecords,
      resolveTerminalPane: () => ({
        handle: 'terminal',
        tabId: 'tab',
        paneRuntimeId: 1,
        leafId: 'leaf',
        ptyId: 'pty',
        connected: true,
        worktreeId: 'folder'
      }),
      getStructuredAgentCliSourceRoute: () => 'native-local' as const,
      getTerminalProcessIncarnation: () => incarnation,
      getAgentStatusRowsForPane: () => [row],
      readPaneAgentIdentity: () => ({
        status: row,
        ended: false,
        executionHost: 'pane-owned' as const
      }),
      sendTerminal: async (
        ...[handle, action, options]: Parameters<
          Parameters<typeof writePtyTranslation>[0]['sendTerminal']
        >
      ) => {
        if (replaceBeforeWrite) {
          incarnation = 'replacement-process'
        }
        await options.beforeWrite?.('pty')
        expect(
          JSON.parse(
            String(
              db
                .prepare(
                  'SELECT translation_json FROM pty_chat_translations ORDER BY rowid DESC LIMIT 1'
                )
                .get()?.translation_json
            )
          )
        ).toEqual({ originalText: '检查代码', submittedText: 'Inspect the code' })
        bytes.push(action.text ?? '')
        return {
          handle,
          accepted: true,
          bytesWritten: Buffer.byteLength(action.text ?? ''),
          writeSettlement: { outcome: 'accepted' as const }
        }
      }
    } satisfies Parameters<typeof writePtyTranslation>[0]
    const prepare = () =>
      preparePtyTranslation(runtime, {
        paneKey: 'pane',
        agent: 'codex',
        ptyId: 'pty',
        translation: { originalText: '检查代码', submittedText: 'Inspect the code' },
        imagePaths: []
      })
    const first = await prepare()
    expect(bytes).toEqual([])
    await expect(
      writePtyTranslation(runtime, { token: first.token, sequence: 0, data: 'Inspect the code' })
    ).resolves.toBe(true)
    await expect(
      writePtyTranslation(runtime, { token: first.token, sequence: 0, data: 'replay' })
    ).rejects.toThrow('already attempted')
    await settlePtyTranslation(runtime, { token: first.token, outcome: 'uncertain' })
    await expect(
      writePtyTranslation(runtime, { token: first.token, sequence: 1, data: 'replay' })
    ).rejects.toThrow('already attempted')
    const delayed = await prepare()
    replaceBeforeWrite = true
    await expect(
      writePtyTranslation(runtime, { token: delayed.token, sequence: 0, data: 'wrong-process' })
    ).rejects.toThrow('execution owner')
    replaceBeforeWrite = false
    incarnation = 'process-1'
    await expect(
      writePtyTranslation(runtime, { token: delayed.token, sequence: 0, data: 'replay' })
    ).rejects.toThrow('already attempted')
    const profile = await prepare()
    currentRecords = recordStore(other)
    await expect(
      writePtyTranslation(runtime, { token: profile.token, sequence: 0, data: 'wrong-profile' })
    ).rejects.toThrow('already attempted')
    expect(bytes).toEqual(['Inspect the code'])
  } finally {
    db.close()
    other.close()
    rmSync(root, { recursive: true, force: true })
  }
})

it('pins subscription enrichment to its opening profile and fences an in-flight callback on unsubscribe', async () => {
  const root = mkdtempSync(join(tmpdir(), 'orca-pty-history-fence-'))
  const db = new Database(':memory:')
  let unsubscribe = () => {}
  let release = () => {}
  try {
    ensurePtyTranslationTable(db)
    const transcriptPath = join(root, 'session.jsonl')
    writeFileSync(
      transcriptPath,
      `${JSON.stringify({ type: 'event_msg', timestamp: '2026-01-01T00:00:00Z', payload: { type: 'user_message', message: 'Previous request' } })}\n`
    )
    let beginEnrichment = () => {}
    const enriching = new Promise<void>((resolve) => {
      beginEnrichment = resolve
    })
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    const records = {
      hostId: 'opening-profile',
      ptyTranslation: async (operation: Parameters<typeof applyPtyTranslationOperation>[1]) => {
        beginEnrichment()
        await held
        return applyPtyTranslationOperation(db, operation)
      }
    }
    let opens = 0
    const runtime = {
      openAgentSessionRecordStore: async () => {
        opens++
        return records
      }
    }
    const delivered: unknown[] = []
    const subscription = await subscribePtyTranslationHistory(runtime, {
      agent: 'codex',
      sessionId: 'session',
      transcriptPath,
      sourceOrder: true,
      initialLimit: 10,
      onInitialSnapshot: (...args) => delivered.push(args),
      onAppend: (...args) => delivered.push(args)
    })
    unsubscribe = subscription.unsubscribe
    await enriching
    expect(opens).toBe(1)
    runtime.openAgentSessionRecordStore = async () => {
      throw new Error('Another profile must not be opened')
    }
    unsubscribe()
    release()
    await new Promise<void>((resolve) => setImmediate(resolve))
    expect(delivered).toEqual([])
  } finally {
    unsubscribe()
    release()
    db.close()
    rmSync(root, { recursive: true, force: true })
  }
})
