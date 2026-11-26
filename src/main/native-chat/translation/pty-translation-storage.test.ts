import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import Database from '../../sqlite/sync-database'
import { applyPtyTranslationOperation, ensurePtyTranslationTable } from './pty-translation-storage'
import {
  ptyTranslationContent,
  ptyTranslationRow,
  type PtyTranslationEntry
} from './pty-translation-evidence'
import type { NativeChatMessage } from '../../../shared/native-chat/native-chat-types'

const translation = { originalText: '检查代码', submittedText: 'Inspect the code' }
function message(
  id: string,
  order: number,
  text: string,
  images: string[] = []
): NativeChatMessage {
  return {
    id,
    role: 'user',
    blocks: [
      { type: 'text', text },
      ...images.map((path) => ({ type: 'image-ref' as const, path }))
    ],
    timestamp: null,
    source: 'hook',
    transcriptOrder: order
  }
}
function entry(
  token: string,
  scope = 'profile-host-file-session',
  imagePaths: string[] = []
): PtyTranslationEntry {
  return {
    token,
    owner: {
      scope,
      agent: 'codex',
      sessionId: 'session',
      transcriptPath: '/provider/transcript',
      paneKey: 'pane',
      workspaceId: 'folder',
      terminal: 'terminal',
      ptyId: 'pty',
      incarnation: 'process-1'
    },
    translation,
    content: ptyTranslationContent(translation.submittedText, imagePaths),
    boundary: ptyTranslationRow(message('boundary', 1, 'Previous request')),
    createdAt: 10_000
  }
}
const evidence = (rows: NativeChatMessage[]) => rows.map((row) => ptyTranslationRow(row)!)

it('retains the original across reopen and never replays claimed writes or settled uncertain sends', () => {
  const root = mkdtempSync(join(tmpdir(), 'orca-pty-translation-'))
  const filename = join(root, 'journal.sqlite')
  let db = new Database(filename)
  try {
    ensurePtyTranslationTable(db)
    applyPtyTranslationOperation(db, { action: 'prepare', entry: entry('ticket') })
    expect(
      applyPtyTranslationOperation(db, {
        action: 'claim',
        token: 'ticket',
        sequence: 0,
        now: 10_001
      }).owner?.incarnation
    ).toBe('process-1')
    db.close()
    db = new Database(filename)
    ensurePtyTranslationTable(db)
    expect(
      JSON.parse(
        String(
          db.prepare('SELECT translation_json FROM pty_chat_translations').get()?.translation_json
        )
      )
    ).toEqual(translation)
    const rows = evidence([
      message('boundary', 1, 'Previous request'),
      message('echo', 2, translation.submittedText)
    ])
    expect(
      applyPtyTranslationOperation(db, {
        action: 'enrich',
        scope: 'profile-host-file-session',
        rows
      }).patches
    ).toEqual([{ key: rows[1]!.key, translation }])
    expect(() =>
      applyPtyTranslationOperation(db, {
        action: 'claim',
        token: 'ticket',
        sequence: 0,
        now: 10_002
      })
    ).toThrow('already attempted')
    expect(
      applyPtyTranslationOperation(db, {
        action: 'claim',
        token: 'ticket',
        sequence: 1,
        now: 10_002
      }).owner?.scope
    ).toBe('profile-host-file-session')
    applyPtyTranslationOperation(db, { action: 'settle', token: 'ticket', outcome: 'uncertain' })
    expect(() =>
      applyPtyTranslationOperation(db, {
        action: 'claim',
        token: 'ticket',
        sequence: 2,
        now: 10_003
      })
    ).toThrow('already attempted')
    expect(
      applyPtyTranslationOperation(db, { action: 'enrich', scope: 'another-profile', rows }).patches
    ).toEqual([])
    expect(
      applyPtyTranslationOperation(db, {
        action: 'enrich',
        scope: 'profile-host-file-session',
        rows
      }).patches
    ).toEqual([{ key: rows[1]!.key, translation }])
    db.close()
    db = new Database(filename)
    expect(
      applyPtyTranslationOperation(db, {
        action: 'enrich',
        scope: 'profile-host-file-session',
        rows
      }).patches
    ).toEqual([{ key: rows[1]!.key, translation }])
    const edited = evidence([
      message('boundary', 1, 'Previous request'),
      message('echo', 2, 'Different content')
    ])
    expect(
      applyPtyTranslationOperation(db, {
        action: 'enrich',
        scope: 'profile-host-file-session',
        rows: edited
      }).patches
    ).toEqual([])
  } finally {
    db.close()
    rmSync(root, { recursive: true, force: true })
  }
})

it('reclaims expired ticket capacity while preserving crash originals and bounded echo matching', () => {
  const db = new Database(':memory:')
  try {
    ensurePtyTranslationTable(db)
    for (let index = 0; index < 256; index++) {
      const pending = entry(`expired-${index}`)
      pending.translation = { ...translation, submittedText: `Submitted request ${index}` }
      pending.content = ptyTranslationContent(pending.translation.submittedText, [])
      applyPtyTranslationOperation(db, { action: 'prepare', entry: pending })
      if (index % 2 === 0) {
        applyPtyTranslationOperation(db, {
          action: 'claim',
          token: pending.token,
          sequence: 0,
          now: 10_001
        })
      }
    }
    expect(() =>
      applyPtyTranslationOperation(db, { action: 'prepare', entry: entry('blocked') })
    ).toThrow('Too many unconfirmed')
    applyPtyTranslationOperation(db, {
      action: 'prepare',
      entry: { ...entry('fresh'), createdAt: 130_001 }
    })
    applyPtyTranslationOperation(db, {
      action: 'claim',
      token: 'fresh',
      sequence: 0,
      now: 130_002
    })
    expect(() =>
      applyPtyTranslationOperation(db, {
        action: 'claim',
        token: 'expired-0',
        sequence: 1,
        now: 130_002
      })
    ).toThrow('expired')
    const rows = evidence([
      message('boundary', 1, 'Previous request'),
      message('old-crash-echo', 2, 'Submitted request 0'),
      message('new-echo', 3, translation.submittedText)
    ])
    expect(
      applyPtyTranslationOperation(db, {
        action: 'enrich',
        scope: 'profile-host-file-session',
        rows
      }).patches
    ).toEqual([
      {
        key: rows[1]!.key,
        translation: { ...translation, submittedText: 'Submitted request 0' }
      },
      { key: rows[2]!.key, translation }
    ])
    expect(db.prepare('SELECT COUNT(*) AS count FROM pty_chat_translations').get()?.count).toBe(257)
  } finally {
    db.close()
  }
})

it('binds only one exact echo after an intact boundary with the same attachment identity', () => {
  const db = new Database(':memory:')
  try {
    ensurePtyTranslationTable(db)
    const boundary = message('boundary', 1, 'Previous request')
    const echo = message('echo', 2, translation.submittedText, ['/image.png'])
    const prepare = (token: string, scope: string) => {
      applyPtyTranslationOperation(db, {
        action: 'prepare',
        entry: entry(token, scope, ['/image.png'])
      })
      applyPtyTranslationOperation(db, { action: 'settle', token, outcome: 'submitted' })
    }
    prepare('one', 'attachments')
    const enrich = (scope: string, rows: NativeChatMessage[]) =>
      applyPtyTranslationOperation(db, { action: 'enrich', scope, rows: evidence(rows) }).patches
    expect(
      enrich('attachments', [
        boundary,
        message('echo', 2, translation.submittedText, ['/other.png'])
      ])
    ).toEqual([])
    expect(enrich('attachments', [message('boundary', 1, 'Replaced boundary'), echo])).toEqual([])
    expect(
      enrich('attachments', [
        boundary,
        echo,
        message('duplicate', 3, translation.submittedText, ['/image.png'])
      ])
    ).toEqual([])
    expect(enrich('attachments', [boundary, echo])).toEqual([
      { key: ptyTranslationRow(echo)!.key, translation }
    ])
    expect(
      enrich('attachments', [
        boundary,
        echo,
        message('later-duplicate', 3, translation.submittedText, ['/image.png'])
      ])
    ).toEqual([])
    prepare('two', 'ambiguous-reservations')
    prepare('three', 'ambiguous-reservations')
    expect(enrich('ambiguous-reservations', [boundary, echo])).toEqual([])
    applyPtyTranslationOperation(db, {
      action: 'prepare',
      entry: entry('not-delivered', 'prepared', ['/image.png'])
    })
    expect(enrich('prepared', [boundary, echo])).toEqual([])
    applyPtyTranslationOperation(db, {
      action: 'delete',
      transcriptPaths: ['/provider/transcript']
    })
    expect(db.prepare('SELECT COUNT(*) AS count FROM pty_chat_translations').get()?.count).toBe(0)
  } finally {
    db.close()
  }
})
