export const PTY_TRANSLATION_SCHEMA = `CREATE TABLE IF NOT EXISTS pty_chat_translations (
    token TEXT PRIMARY KEY, scope TEXT NOT NULL, transcript_path TEXT NOT NULL,
    owner_json TEXT NOT NULL, translation_json TEXT NOT NULL, content_key TEXT NOT NULL,
    boundary_json TEXT, state TEXT NOT NULL, next_sequence INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL, bound_key TEXT, bound_identity TEXT
  );
  CREATE INDEX IF NOT EXISTS pty_chat_translation_scope ON pty_chat_translations(scope, state);
  CREATE UNIQUE INDEX IF NOT EXISTS pty_chat_translation_echo
    ON pty_chat_translations(scope, bound_key) WHERE bound_key IS NOT NULL;
  CREATE INDEX IF NOT EXISTS pty_chat_translation_content
    ON pty_chat_translations(scope, content_key, state);`
