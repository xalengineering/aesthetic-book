-- Migration 0007: Wave 2 Security Hardening (Stateful Admin Sessions, Webhook Dedup, WA Context Binding)

ALTER TABLE appointments ADD COLUMN reminder_wamid TEXT;

CREATE INDEX IF NOT EXISTS idx_appointments_reminder_wamid
  ON appointments(reminder_wamid)
  WHERE reminder_wamid IS NOT NULL;

CREATE TABLE IF NOT EXISTS admin_session_revocations (
  token_hash TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_admin_session_revocations_expires
  ON admin_session_revocations(expires_at);

CREATE TABLE IF NOT EXISTS webhook_dedup (
  event_id TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_webhook_dedup_expires
  ON webhook_dedup(expires_at);
