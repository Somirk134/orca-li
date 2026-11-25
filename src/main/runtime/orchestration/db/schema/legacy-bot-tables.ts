// Retain legacy tables when opening profiles created by earlier builds.
export const BOT_CONVERSATION_ACTS_FOR_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS bot_conversation_acts_for (
  session_id   TEXT PRIMARY KEY,
  acts_for     TEXT NOT NULL,
  triggered_by TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
`

export const BOT_RUN_RESEND_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS bot_run_resends (
  run_id     TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`
