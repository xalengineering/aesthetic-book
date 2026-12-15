-- Migration 0008: Multi-service appointments & optional add-on duration on services
ALTER TABLE services ADD COLUMN addon_duration_minutes INTEGER;
ALTER TABLE appointments ADD COLUMN service_ids_json TEXT;
ALTER TABLE appointments ADD COLUMN service_names_snapshot TEXT;
