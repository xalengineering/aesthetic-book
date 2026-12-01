-- Migration 0005: Invite-Only Registration & Waitlist Leads
CREATE TABLE IF NOT EXISTS invite_codes (
  code TEXT PRIMARY KEY,
  note TEXT,
  max_uses INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS waitlist_leads (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  studio_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'lash',
  instagram_handle TEXT,
  whatsapp_phone TEXT,
  notes TEXT,
  privacy_policy_version TEXT NOT NULL,
  privacy_accepted_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_waitlist_status_created
  ON waitlist_leads (status, created_at DESC);

ALTER TABLE studios ADD COLUMN invite_code_used TEXT;
