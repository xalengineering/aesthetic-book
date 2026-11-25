-- Migration 0001: Initial Multi-Tenant Schema for Aesthetic-Book (Cloudflare D1 / SQLite)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS studios (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'lash',
  assistant_name TEXT NOT NULL DEFAULT 'Chiara',
  timezone TEXT NOT NULL DEFAULT 'Europe/Rome',
  opening_hours_json TEXT NOT NULL DEFAULT '{"1":[["09:00","19:00"]],"2":[["09:00","19:00"]],"3":[["09:00","19:00"]],"4":[["09:00","19:00"]],"5":[["09:00","19:00"]],"6":[["09:00","13:00"]],"0":[]}',
  booking_rules_json TEXT NOT NULL DEFAULT '{"pause_minutes":15,"require_deposit":false,"deposit_amount_eur":0,"differentiate_refill_pricing":false,"ask_external_work_removal":true,"reminder_hours_before":24}',
  ig_account_id TEXT,
  ig_access_token_enc TEXT,
  owner_alert_whatsapp TEXT,
  plan_tier TEXT NOT NULL DEFAULT 'pilot',
  monthly_wa_reminder_cap INTEGER NOT NULL DEFAULT 100,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  studio_id TEXT NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY,
  studio_id TEXT NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  studio_id TEXT NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  price_cents INTEGER NOT NULL,
  duration_minutes INTEGER NOT NULL,
  is_refill INTEGER NOT NULL DEFAULT 0,
  refill_weeks_recommended INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  studio_id TEXT NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone_e164 TEXT,
  ig_scoped_user_id TEXT,
  ig_username TEXT,
  notes TEXT,
  allergies TEXT,
  technical_profile_json TEXT NOT NULL DEFAULT '{}',
  gdpr_health_consent_at TEXT,
  photo_consent_at TEXT,
  no_show_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (studio_id, phone_e164),
  UNIQUE (studio_id, ig_scoped_user_id)
);

-- Foto tecniche private (fallback D1 finche' R2 non e' abilitato; supporta anche r2_key)
CREATE TABLE IF NOT EXISTS client_photos (
  id TEXT PRIMARY KEY,
  studio_id TEXT NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Prima/Dopo',
  mime_type TEXT NOT NULL DEFAULT 'image/webp',
  r2_key TEXT,
  data_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  studio_id TEXT NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  service_id TEXT REFERENCES services(id) ON DELETE SET NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  status TEXT NOT NULL DEFAULT 'booked',
  reminder_sent_at TEXT,
  confirmed_at TEXT,
  manage_token TEXT NOT NULL UNIQUE,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  studio_id TEXT NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  client_id TEXT REFERENCES clients(id) ON DELETE SET NULL,
  channel TEXT NOT NULL,
  external_user_id TEXT NOT NULL,
  ai_paused INTEGER NOT NULL DEFAULT 0,
  ai_paused_until TEXT,
  escalation_reason TEXT,
  last_user_message_at TEXT NOT NULL,
  UNIQUE (studio_id, channel, external_user_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender TEXT NOT NULL,
  body TEXT NOT NULL,
  external_message_id TEXT UNIQUE,
  flagged_category TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS finance_entries (
  id TEXT PRIMARY KEY,
  studio_id TEXT NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  entry_type TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  category TEXT NOT NULL,
  appointment_id TEXT REFERENCES appointments(id) ON DELETE SET NULL,
  occurred_on TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS usage_ledger (
  id TEXT PRIMARY KEY,
  studio_id TEXT NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  period_ym TEXT NOT NULL,
  wa_utility_sent INTEGER NOT NULL DEFAULT 0,
  ai_turns_count INTEGER NOT NULL DEFAULT 0,
  UNIQUE (studio_id, period_ym)
);

CREATE INDEX IF NOT EXISTS idx_appointments_studio_starts ON appointments(studio_id, starts_at);
CREATE INDEX IF NOT EXISTS idx_appointments_reminder_scan ON appointments(status, reminder_sent_at, starts_at);
CREATE INDEX IF NOT EXISTS idx_clients_studio ON clients(studio_id);
CREATE INDEX IF NOT EXISTS idx_services_studio ON services(studio_id);
CREATE INDEX IF NOT EXISTS idx_finance_studio_date ON finance_entries(studio_id, occurred_on);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
