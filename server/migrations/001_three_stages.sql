-- Three-stage event migration for an existing BIGBANG VIP Challenge database.
-- server/db.js runs the equivalent steps on startup. Do not delete player rows.
-- Fresh databases already create this shape from server/db.js.

ALTER TABLE players ADD COLUMN IF NOT EXISTS session_hash TEXT;
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS stage TEXT;
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS voucher_status TEXT;
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS voucher_claimed_at TEXT;
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS finalist_status TEXT;
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS offline_result TEXT;
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS is_champion INTEGER;
UPDATE attempts SET stage = 'main' WHERE stage IS NULL OR stage = '';
UPDATE attempts SET voucher_status = 'not_claimed' WHERE voucher_status IS NULL OR voucher_status = '';
UPDATE attempts SET finalist_status = 'none' WHERE finalist_status IS NULL OR finalist_status = '';
UPDATE attempts SET offline_result = '' WHERE offline_result IS NULL;
UPDATE attempts SET is_champion = 0 WHERE is_champion IS NULL;
ALTER TABLE attempts DROP CONSTRAINT IF EXISTS attempts_player_id_key;
ALTER TABLE attempts DROP CONSTRAINT IF EXISTS attempts_token_hash_key;
CREATE UNIQUE INDEX IF NOT EXISTS attempts_player_stage_uidx ON attempts (player_id, stage);
CREATE UNIQUE INDEX IF NOT EXISTS players_session_hash_uidx ON players (session_hash);
ALTER TABLE event_controls ADD COLUMN IF NOT EXISTS opens_at TEXT;
ALTER TABLE event_controls ADD COLUMN IF NOT EXISTS use_schedule INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS event_controls (
  stage_key TEXT PRIMARY KEY,
  is_open INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);
INSERT INTO event_controls (stage_key, is_open, updated_at)
SELECT 'warmup', 1, NOW()::text
WHERE NOT EXISTS (SELECT 1 FROM event_controls WHERE stage_key = 'warmup');
INSERT INTO event_controls (stage_key, is_open, updated_at)
SELECT 'main', 0, NOW()::text
WHERE NOT EXISTS (SELECT 1 FROM event_controls WHERE stage_key = 'main');
