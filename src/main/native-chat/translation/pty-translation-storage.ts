import type Database from '../../sqlite/sync-database'
import type {
  PtyTranslationOperation,
  PtyTranslationResult,
  PtyTranslationRow
} from './pty-translation-evidence'
import { PTY_TRANSLATION_SCHEMA } from './pty-translation-schema'

type StoredTranslation = {
  token: string
  translation_json: string
  content_key: string
  boundary_json: string | null
}

export function ensurePtyTranslationTable(db: Database.Database): void {
  db.exec(PTY_TRANSLATION_SCHEMA)
}

export function applyPtyTranslationOperation(
  db: Database.Database,
  operation: PtyTranslationOperation
): PtyTranslationResult {
  switch (operation.action) {
    case 'prepare': {
      const { entry } = operation
      const count = db
        .prepare(
          "SELECT COUNT(*) AS count FROM pty_chat_translations WHERE scope=? AND state IN ('prepared','attempted') AND created_at>=?"
        )
        .get(entry.owner.scope, entry.createdAt - 120_000)
      if (Number(count?.count) >= 256) {
        throw new Error('Too many unconfirmed translated sends in this conversation.')
      }
      db.prepare(`INSERT INTO pty_chat_translations
        (token,scope,transcript_path,owner_json,translation_json,content_key,boundary_json,state,created_at)
        VALUES(?,?,?,?,?,?,?,'prepared',?)`).run(
        entry.token,
        entry.owner.scope,
        entry.transcriptPath ?? entry.owner.transcriptPath,
        JSON.stringify(entry.owner),
        JSON.stringify(entry.translation),
        entry.content,
        entry.boundary ? JSON.stringify(entry.boundary) : null,
        entry.createdAt
      )
      return { kind: 'pty-translation' }
    }
    case 'claim': {
      const row = db
        .prepare(
          "SELECT owner_json FROM pty_chat_translations WHERE token=? AND state IN ('prepared','attempted') AND next_sequence=? AND created_at>=?"
        )
        .get(operation.token, operation.sequence, operation.now - 120_000)
      if (!row) {
        throw new Error(
          'The translated send expired or a write was already attempted. Review the draft again.'
        )
      }
      db.prepare(
        "UPDATE pty_chat_translations SET state='attempted',next_sequence=next_sequence+1 WHERE token=?"
      ).run(operation.token)
      return { kind: 'pty-translation', owner: JSON.parse(String(row.owner_json)) }
    }
    case 'settle': {
      const row = db
        .prepare('SELECT owner_json FROM pty_chat_translations WHERE token=?')
        .get(operation.token)
      db.prepare(
        "UPDATE pty_chat_translations SET state=? WHERE token=? AND state IN ('prepared','attempted')"
      ).run(operation.outcome, operation.token)
      return {
        kind: 'pty-translation',
        ...(row ? { owner: JSON.parse(String(row.owner_json)) } : {})
      }
    }
    case 'delete': {
      const remove = db.prepare(
        "DELETE FROM pty_chat_translations WHERE transcript_path=? OR json_extract(owner_json,'$.transcriptPath')=?"
      )
      for (const path of operation.transcriptPaths) {
        remove.run(path, path)
      }
      return { kind: 'pty-translation' }
    }
    case 'enrich':
      return enrichPtyTranslations(db, operation.scope, operation.rows)
  }
}

function enrichPtyTranslations(
  db: Database.Database,
  scope: string,
  rows: PtyTranslationRow[]
): PtyTranslationResult {
  const patches: NonNullable<PtyTranslationResult['patches']> = []
  const bound = new Set<string>()
  const findBound =
    db.prepare(`SELECT token,translation_json,bound_identity,boundary_json,content_key FROM pty_chat_translations
    WHERE scope=? AND bound_key=?`)
  for (const row of rows) {
    const previous = findBound.get(scope, row.key)
    if (previous) {
      const boundary: PtyTranslationRow | null = previous.boundary_json
        ? JSON.parse(String(previous.boundary_json))
        : null
      const savedBoundary = boundary
        ? rows.find((candidate) => candidate.key === boundary.key)
        : null
      const ambiguous =
        (!boundary || savedBoundary) &&
        rows.filter(
          (candidate) =>
            candidate.order > (boundary?.order ?? -1) && candidate.content === previous.content_key
        ).length > 1
      if (ambiguous || (savedBoundary && savedBoundary.identity !== boundary?.identity)) {
        db.prepare(
          'UPDATE pty_chat_translations SET bound_key=NULL,bound_identity=NULL WHERE token=?'
        ).run(String(previous.token))
        continue
      }
      bound.add(row.key)
      if (previous.bound_identity === row.identity) {
        patches.push({ key: row.key, translation: JSON.parse(String(previous.translation_json)) })
      }
    }
  }
  const findHeld = db.prepare(`SELECT token,translation_json,content_key,boundary_json
    FROM pty_chat_translations WHERE scope=? AND content_key=?
    AND state IN ('attempted','submitted','uncertain')
    AND bound_key IS NULL ORDER BY created_at LIMIT 257`)
  const held: StoredTranslation[] = []
  for (const content of new Set(rows.flatMap((row) => (row.content ? [row.content] : [])))) {
    const matching = findHeld.all(scope, content).map((row) => ({
      token: String(row.token),
      translation_json: String(row.translation_json),
      content_key: String(row.content_key),
      boundary_json: row.boundary_json === null ? null : String(row.boundary_json)
    }))
    if (held.length + matching.length <= 256) {
      held.push(...matching)
    }
  }
  const candidates = held.flatMap((entry) => {
    const boundary: PtyTranslationRow | null = entry.boundary_json
      ? JSON.parse(entry.boundary_json)
      : null
    if (
      boundary &&
      !rows.some((row) => row.key === boundary.key && row.identity === boundary.identity)
    ) {
      return []
    }
    const matches = rows.filter(
      (row) =>
        !bound.has(row.key) &&
        row.order > (boundary?.order ?? -1) &&
        row.content === entry.content_key
    )
    return matches.length === 1 ? [{ entry, row: matches[0]! }] : []
  })
  const bind = db.prepare(`UPDATE pty_chat_translations SET bound_key=?,bound_identity=?
    WHERE token=? AND bound_key IS NULL`)
  for (const { entry, row } of candidates) {
    if (candidates.filter((candidate) => candidate.row.key === row.key).length !== 1) {
      continue
    }
    bind.run(row.key, row.identity, entry.token)
    patches.push({ key: row.key, translation: JSON.parse(entry.translation_json) })
  }
  return { kind: 'pty-translation', patches }
}
