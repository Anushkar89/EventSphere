DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS audit_logs;
DROP INDEX IF EXISTS idx_registrations_event_status_time;
ALTER TABLE events
  DROP COLUMN IF EXISTS poster_storage_key;
