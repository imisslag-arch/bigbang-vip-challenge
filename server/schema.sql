-- BIGBANG VIP Challenge three-stage schema.
-- Applied automatically on server start. See server/migrations/001_three_stages.sql
-- for an existing database. One phone number, one player, one attempt per stage.

CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  nickname TEXT NOT NULL,
  phone_normalized TEXT NOT NULL UNIQUE,
  phone_display TEXT NOT NULL,
  session_hash TEXT,
  consent INTEGER NOT NULL,
  consent_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  event_terms_accepted INTEGER NOT NULL DEFAULT 0,
  event_terms_version TEXT,
  event_terms_accepted_at TEXT,
  marketing_consent INTEGER NOT NULL DEFAULT 0,
  marketing_consent_at TEXT
);
CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  token_hash TEXT,
  stage TEXT NOT NULL DEFAULT 'main',
  status TEXT NOT NULL,
  started_at TEXT,
  completed_at TEXT,
  elapsed_seconds INTEGER,
  elapsed_display TEXT,
  score INTEGER,
  easy_score INTEGER,
  hell_score INTEGER,
  song_score INTEGER,
  rank_title TEXT,
  rank_id TEXT,
  round_json TEXT,
  answers_json TEXT,
  selection_json TEXT,
  current_index INTEGER NOT NULL DEFAULT 0,
  manual_score INTEGER NOT NULL DEFAULT 0,
  prize_eligible INTEGER NOT NULL DEFAULT 0,
  winner_status TEXT NOT NULL DEFAULT 'none',
  contact_status TEXT NOT NULL DEFAULT 'not_contacted',
  admin_notes TEXT NOT NULL DEFAULT '',
  voucher_status TEXT NOT NULL DEFAULT 'not_claimed',
  voucher_claimed_at TEXT,
  finalist_status TEXT NOT NULL DEFAULT 'none',
  offline_result TEXT NOT NULL DEFAULT '',
  is_champion INTEGER NOT NULL DEFAULT 0,
  UNIQUE (player_id, stage)
);
CREATE TABLE IF NOT EXISTS event_controls (
  stage_key TEXT PRIMARY KEY,
  is_open INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  opens_at TEXT,
  use_schedule INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  action TEXT NOT NULL,
  player_id TEXT,
  detail TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS attempts_status_idx ON attempts (status);
CREATE INDEX IF NOT EXISTS players_phone_idx ON players (phone_normalized);
CREATE UNIQUE INDEX IF NOT EXISTS players_session_hash_uidx ON players (session_hash);
CREATE UNIQUE INDEX IF NOT EXISTS attempts_player_stage_uidx ON attempts (player_id, stage);
