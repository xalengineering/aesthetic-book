-- Migration 0006: Security Hardening (Unique IG Account Routing, D1 Rate Limits, Security Audit Log)

CREATE UNIQUE INDEX IF NOT EXISTS idx_studios_ig_account_id_unique
  ON studios(ig_account_id)
  WHERE ig_account_id IS NOT NULL AND ig_account_id != '';

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  window_reset_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_reset
  ON rate_limits(window_reset_at);

CREATE TABLE IF NOT EXISTS security_audit_logs (
  id TEXT PRIMARY KEY,
  studio_id TEXT,
  event_type TEXT NOT NULL,
  actor_ip_hash TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_security_audit_studio_created
  ON security_audit_logs(studio_id, created_at DESC);
