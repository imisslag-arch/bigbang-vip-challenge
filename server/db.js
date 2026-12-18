"use strict";

const fs = require("fs");
const path = require("path");
const { AsyncLocalStorage } = require("async_hooks");

const als = new AsyncLocalStorage();
let chain = Promise.resolve();
let sqliteDb = null;
let pool = null;
let mode = "";

const SCHEMA = `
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
`;

function enqueue(fn) {
  if (als.getStore() && als.getStore().inDb) return Promise.resolve().then(fn);
  const run = chain.then(() => als.run({ inDb: true, client: null }, fn));
  chain = run.then(() => {}, () => {});
  return run;
}

function isUniqueError(error) {
  if (!error) return false;
  if (error.code === "23505") return true;
  const message = String(error.message || "");
  return /UNIQUE/i.test(message) || error.code === "SQLITE_CONSTRAINT_UNIQUE";
}

function placeholders(sql) {
  if (mode !== "pg") return sql;
  let n = 0;
  return sql.replace(/\?/g, () => "$" + (++n));
}

async function query(sql, params) {
  const values = params || [];
  if (mode === "pg") {
    const store = als.getStore();
    const runner = store && store.client ? store.client : pool;
    const result = await runner.query(placeholders(sql), values);
    return result;
  }
  const statement = sqliteDb.prepare(sql);
  const verb = sql.trim().slice(0, 6).toUpperCase();
  if (verb === "SELECT") {
    if (/LIMIT 1\b/i.test(sql)) return { rows: compact(statement.get(...values)) };
    return { rows: statement.all(...values) };
  }
  const info = statement.run(...values);
  return { rows: [], rowCount: info.changes };
}

function compact(row) {
  return row ? [row] : [];
}

async function get(sql, params) {
  return enqueue(async () => {
    const result = await query(sql, params);
    return result.rows[0] || null;
  });
}

async function all(sql, params) {
  return enqueue(async () => {
    const result = await query(sql, params);
    return result.rows;
  });
}

async function run(sql, params) {
  return enqueue(async () => query(sql, params));
}

async function transaction(fn) {
  return enqueue(async () => {
    if (mode === "pg") {
      const client = await pool.connect();
      als.getStore().client = client;
      try {
        await client.query("BEGIN");
        const value = await fn();
        await client.query("COMMIT");
        return value;
      } catch (error) {
        try { await client.query("ROLLBACK"); } catch (rollbackError) { void rollbackError; }
        throw error;
      } finally {
        als.getStore().client = null;
        client.release();
      }
    }
    sqliteDb.exec("BEGIN IMMEDIATE");
    try {
      const value = await fn();
      sqliteDb.exec("COMMIT");
      return value;
    } catch (error) {
      sqliteDb.exec("ROLLBACK");
      throw error;
    }
  });
}

async function ensureColumn(table, column, type) {
  if (mode === "pg") {
    await pool.query("ALTER TABLE " + table + " ADD COLUMN IF NOT EXISTS " + column + " " + type);
    return;
  }
  const columns = sqliteDb.prepare("PRAGMA table_info(" + table + ")").all();
  if (!columns.some((item) => item.name === column)) {
    sqliteDb.exec("ALTER TABLE " + table + " ADD COLUMN " + column + " " + type);
  }
}

async function migrate() {
  const statements = SCHEMA.split(";").map((part) => part.trim()).filter(Boolean);
  for (const statement of statements) {
    if (mode === "pg") await pool.query(statement);
    else sqliteDb.exec(statement);
  }
  await ensureColumn("attempts", "selection_json", "TEXT");
  await ensureColumn("players", "session_hash", "TEXT");
  await ensureColumn("attempts", "stage", "TEXT");
  await ensureColumn("attempts", "voucher_status", "TEXT");
  await ensureColumn("attempts", "voucher_claimed_at", "TEXT");
  await ensureColumn("attempts", "finalist_status", "TEXT");
  await ensureColumn("attempts", "offline_result", "TEXT");
  await ensureColumn("attempts", "is_champion", "INTEGER");
  await ensureColumn("attempts", "lucky_eligible", "INTEGER NOT NULL DEFAULT 0");
  await ensureColumn("attempts", "lucky_winner", "INTEGER NOT NULL DEFAULT 0");
  await ensureColumn("event_controls", "opens_at", "TEXT");
  await ensureColumn("event_controls", "use_schedule", "INTEGER NOT NULL DEFAULT 0");
  await ensureColumn("players", "event_terms_accepted", "INTEGER NOT NULL DEFAULT 0");
  await ensureColumn("players", "event_terms_version", "TEXT");
  await ensureColumn("players", "event_terms_accepted_at", "TEXT");
  await ensureColumn("players", "marketing_consent", "INTEGER NOT NULL DEFAULT 0");
  await ensureColumn("players", "marketing_consent_at", "TEXT");
  if (mode === "sqlite") rebuildAttemptsIfNeeded();
  else await relaxAttemptUniqueness();
  const stamp = new Date().toISOString();
  const fill = mode === "pg"
    ? "UPDATE attempts SET stage = 'main' WHERE stage IS NULL"
    : "UPDATE attempts SET stage = 'main' WHERE stage IS NULL OR stage = ''";
  if (mode === "pg") await pool.query(fill);
  else sqliteDb.exec(fill);
  if (mode === "pg") {
    await pool.query("UPDATE attempts SET voucher_status = 'not_claimed' WHERE voucher_status IS NULL");
    await pool.query("UPDATE attempts SET finalist_status = 'none' WHERE finalist_status IS NULL");
    await pool.query("UPDATE attempts SET offline_result = '' WHERE offline_result IS NULL");
    await pool.query("UPDATE attempts SET is_champion = 0 WHERE is_champion IS NULL");
    await pool.query("UPDATE players SET session_hash = (SELECT a.token_hash FROM attempts a WHERE a.player_id = players.id AND a.token_hash IS NOT NULL LIMIT 1) WHERE session_hash IS NULL");
    await pool.query("CREATE UNIQUE INDEX IF NOT EXISTS players_session_hash_uidx ON players (session_hash)");
    await pool.query("CREATE UNIQUE INDEX IF NOT EXISTS attempts_player_stage_uidx ON attempts (player_id, stage)");
    await pool.query("INSERT INTO event_controls (stage_key, is_open, updated_at) SELECT 'warmup', 1, $1 WHERE NOT EXISTS (SELECT 1 FROM event_controls WHERE stage_key = 'warmup')", [stamp]);
    await pool.query("INSERT INTO event_controls (stage_key, is_open, updated_at) SELECT 'main', 0, $1 WHERE NOT EXISTS (SELECT 1 FROM event_controls WHERE stage_key = 'main')", [stamp]);
  } else {
    sqliteDb.exec("UPDATE attempts SET voucher_status = 'not_claimed' WHERE voucher_status IS NULL OR voucher_status = ''");
    sqliteDb.exec("UPDATE attempts SET finalist_status = 'none' WHERE finalist_status IS NULL OR finalist_status = ''");
    sqliteDb.exec("UPDATE attempts SET offline_result = '' WHERE offline_result IS NULL");
    sqliteDb.exec("UPDATE attempts SET is_champion = 0 WHERE is_champion IS NULL");
    sqliteDb.exec("UPDATE players SET session_hash = (SELECT a.token_hash FROM attempts a WHERE a.player_id = players.id AND a.token_hash IS NOT NULL LIMIT 1) WHERE session_hash IS NULL");
    sqliteDb.exec("CREATE UNIQUE INDEX IF NOT EXISTS players_session_hash_uidx ON players (session_hash)");
    sqliteDb.exec("CREATE UNIQUE INDEX IF NOT EXISTS attempts_player_stage_uidx ON attempts (player_id, stage)");
    sqliteDb.exec("CREATE INDEX IF NOT EXISTS attempts_stage_status_idx ON attempts (stage, status)");
    sqliteDb.prepare("INSERT INTO event_controls (stage_key, is_open, updated_at) SELECT 'warmup', 1, ? WHERE NOT EXISTS (SELECT 1 FROM event_controls WHERE stage_key = 'warmup')").run(stamp);
    sqliteDb.prepare("INSERT INTO event_controls (stage_key, is_open, updated_at) SELECT 'main', 0, ? WHERE NOT EXISTS (SELECT 1 FROM event_controls WHERE stage_key = 'main')").run(stamp);
  }
}

function rebuildAttemptsIfNeeded() {
  const row = sqliteDb.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'attempts'").get();
  const sql = row && row.sql ? row.sql : "";
  if (!/player_id TEXT NOT NULL UNIQUE/i.test(sql) && !/token_hash TEXT NOT NULL UNIQUE/i.test(sql)) return;
  sqliteDb.exec("BEGIN");
  sqliteDb.exec(`CREATE TABLE attempts_v2 (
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
  )`);
  sqliteDb.exec(`INSERT INTO attempts_v2 (
    id, player_id, token_hash, stage, status, started_at, completed_at, elapsed_seconds, elapsed_display,
    score, easy_score, hell_score, song_score, rank_title, rank_id, round_json, answers_json, selection_json,
    current_index, manual_score, prize_eligible, winner_status, contact_status, admin_notes,
    voucher_status, voucher_claimed_at, finalist_status, offline_result, is_champion
  )
  SELECT id, player_id, token_hash, COALESCE(NULLIF(stage, ''), 'main'), status, started_at, completed_at, elapsed_seconds, elapsed_display,
    score, easy_score, hell_score, song_score, rank_title, rank_id, round_json, answers_json, selection_json,
    current_index, manual_score, prize_eligible, winner_status, contact_status, admin_notes,
    COALESCE(NULLIF(voucher_status, ''), 'not_claimed'), voucher_claimed_at, COALESCE(NULLIF(finalist_status, ''), 'none'),
    COALESCE(offline_result, ''), COALESCE(is_champion, 0)
  FROM attempts`);
  sqliteDb.exec("DROP TABLE attempts");
  sqliteDb.exec("ALTER TABLE attempts_v2 RENAME TO attempts");
  sqliteDb.exec("COMMIT");
}

async function relaxAttemptUniqueness() {
  await pool.query("ALTER TABLE attempts DROP CONSTRAINT IF EXISTS attempts_player_id_key");
  await pool.query("ALTER TABLE attempts DROP CONSTRAINT IF EXISTS attempts_token_hash_key");
}

async function init() {
  if (mode) return mode;
  if (process.env.DATABASE_URL) {
    const { Pool } = require("pg");
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: /supabase\.(co|com)|render\.com/i.test(process.env.DATABASE_URL) ? { rejectUnauthorized: false } : undefined
    });
    mode = "pg";
  } else {
    const { DatabaseSync } = require("node:sqlite");
    const file = process.env.DB_FILE || path.join(__dirname, "..", "data", "vip.sqlite");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    sqliteDb = new DatabaseSync(file);
    sqliteDb.exec("PRAGMA journal_mode = WAL");
    sqliteDb.exec("PRAGMA foreign_keys = ON");
    mode = "sqlite";
    console.warn("DATABASE_URL is not set. Using local SQLite at " + file + ". This file is for development and tests. Production must use Supabase Postgres so data survives redeploy.");
  }
  await migrate();
  return mode;
}

async function close() {
  if (pool) await pool.end();
  if (sqliteDb) sqliteDb.close();
  pool = null;
  sqliteDb = null;
  mode = "";
  chain = Promise.resolve();
}

module.exports = { init, get, all, run, transaction, close, isUniqueError };
