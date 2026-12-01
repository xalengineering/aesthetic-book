-- Migration 0003: GDPR Compliance (Consent Ledger, Art. 18 Restriction, Retention TTL, Studio Privacy Acceptance)

ALTER TABLE users ADD COLUMN privacy_policy_version TEXT;
ALTER TABLE users ADD COLUMN privacy_accepted_at TEXT;

ALTER TABLE clients ADD COLUMN wa_reminder_consent_at TEXT;
ALTER TABLE clients ADD COLUMN wa_reminder_opt_out INTEGER NOT NULL DEFAULT 0;
ALTER TABLE clients ADD COLUMN processing_restricted INTEGER NOT NULL DEFAULT 0;
ALTER TABLE clients ADD COLUMN retention_expires_at TEXT;

CREATE TABLE IF NOT EXISTS consent_records (
  id TEXT PRIMARY KEY,
  studio_id TEXT NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  purpose TEXT NOT NULL,
  granted INTEGER NOT NULL,
  policy_version TEXT NOT NULL,
  mechanism TEXT NOT NULL,
  ip_hash TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_consent_records_studio_subject
  ON consent_records(studio_id, subject_type, subject_id, created_at);

CREATE INDEX IF NOT EXISTS idx_clients_retention
  ON clients(retention_expires_at);
