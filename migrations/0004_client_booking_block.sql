-- Migration 0004: Manual booking block flag on clients
ALTER TABLE clients ADD COLUMN booking_blocked INTEGER NOT NULL DEFAULT 0;
