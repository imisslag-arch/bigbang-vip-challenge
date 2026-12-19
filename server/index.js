"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

function loadLocalEnv() {
  const envFile = path.join(__dirname, "..", ".env");
  if (!fs.existsSync(envFile)) return;
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const eq = trimmed.indexOf("=");
    const key = trimmed.slice(0, eq).trim();
    if (!key || process.env[key] != null) continue;
    process.env[key] = trimmed.slice(eq + 1).trim();
  }
}
loadLocalEnv();

const db = require("./db");
const phone = require("./phone");
const quiz = require("./quiz");

const ROOT = path.join(__dirname, "..");
const PORT = Number(process.env.PORT || 8780);
const REGISTER_IP_LIMIT = Number(process.env.RATE_LIMIT_REGISTER || 300);
const REGISTER_PHONE_LIMIT = Number(process.env.RATE_LIMIT_REGISTER_PHONE || 8);
const LOGIN_LIMIT = Number(process.env.RATE_LIMIT_LOGIN || 8);
const hits = new Map();

function sha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function newId(prefix) {
  return prefix + crypto.randomBytes(4).toString("hex").toUpperCase();
}

function json(res, status, body, extraHeaders) {
  const payload = JSON.stringify(body);
  res.writeHead(status, Object.assign({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  }, extraHeaders || {}));
  res.end(payload);
}

function clientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded) return String(forwarded).split(",")[0].trim();
  return req.socket.remoteAddress || "local";
}

function limited(key, limit) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((stamp) => now - stamp < 10 * 60 * 1000);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return true;
  }
  recent.push(now);
  hits.set(key, recent);
  return false;
}

function cookies(req) {
  const out = {};
  String(req.headers.cookie || "").split(";").forEach((part) => {
    const index = part.indexOf("=");
    if (index < 0) return;
    const key = part.slice(0, index).trim();
    out[key] = decodeURIComponent(part.slice(index + 1).trim());
  });
  return out;
}

function secureCookie(req) {
  return req.headers["x-forwarded-proto"] === "https";
}

function setCookie(req, name, value, maxAge) {
  const parts = [name + "=" + encodeURIComponent(value), "HttpOnly", "SameSite=Lax", "Path=/", "Max-Age=" + maxAge];
  if (secureCookie(req)) parts.push("Secure");
  return parts.join("; ");
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === String(req.headers["x-forwarded-host"] || req.headers.host || "");
  } catch (error) {
    return false;
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 100000) {
        reject(Object.assign(new Error("Body too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
      catch (error) { reject(Object.assign(new Error("Invalid JSON"), { status: 400 })); }
    });
    req.on("error", reject);
  });
}

async function audit(action, playerId, detail) {
  await db.run(
    "INSERT INTO audit_log (id, created_at, action, player_id, detail) VALUES (?, ?, ?, ?, ?)",
    [crypto.randomBytes(8).toString("hex"), new Date().toISOString(), action, playerId || null, JSON.stringify(detail || {})]
  );
}

async function playerByToken(token) {
  if (!token) return null;
  return db.get(
    "SELECT id AS player_id, full_name, nickname, phone_normalized, phone_display, created_at AS registered_at FROM players WHERE session_hash = ? LIMIT 1",
    [sha256(token)]
  );
}

async function attemptFor(playerId, stage) {
  return db.get("SELECT * FROM attempts WHERE player_id = ? AND stage = ? LIMIT 1", [playerId, stage]);
}

async function stageControl(stage) {
  return db.get("SELECT is_open, opens_at, use_schedule FROM event_controls WHERE stage_key = ? LIMIT 1", [stage]);
}

function controlIsOpen(row) {
  return !!(row && Number(row.is_open) === 1);
}

async function stageOpen(stage) {
  return controlIsOpen(await stageControl(stage));
}

function whatsappLink(player, score) {
  const message = [
    "Hi YEW SPACE! I've completed the BIGBANG VIP Challenge – THE MAIN CHALLENGE!",
    "",
    "Nickname: " + player.nickname,
    "Phone Number: " + player.phone_display,
    "Score: " + score + "/10",
    "",
    "I've shared your Instagram Feed Post to my IG Story and would like to claim my RM20 vivo Rental Voucher!",
    "",
    "Thank you! 💛"
  ].join("\n");
  return "https://wa.me/60129088599?text=" + encodeURIComponent(message);
}

function publicQuestions(round) {
  return round.map(quiz.toPublicQuestion);
}

function resultPayload(row) {
  return {
    score: row.score,
    easyScore: row.easy_score,
    hardScore: row.hell_score,
    songScore: row.song_score,
    breakdown: { easy: row.easy_score || 0, hard: row.hell_score || 0, song: row.song_score || 0 },
    rankTitle: row.rank_title,
    rankId: row.rank_id,
    elapsedSeconds: row.elapsed_seconds,
    elapsedDisplay: row.elapsed_display,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    nickname: row.nickname,
    stage: row.stage,
    place: row.place || null,
    whatsappUrl: row.stage === "main" ? whatsappLink(row, row.score) : null
  };
}

function stageSession(row, stage) {
  const now = new Date().toISOString();
  if (!row || row.status === "pending") return { stage, status: "ready", serverNow: now };
  if (row.status === "completed") return { stage, status: "completed", result: resultPayload(row), serverNow: now };
  const round = JSON.parse(row.round_json || "[]");
  return {
    stage,
    status: "in_progress",
    startedAt: row.started_at,
    index: row.current_index,
    total: round.length,
    questions: publicQuestions(round),
    serverNow: now
  };
}

async function requirePlayer(req, res) {
  const token = cookies(req).vip_session;
  const row = await playerByToken(token);
  if (!row) {
    json(res, 401, { error: "unauthorized", message: "Register before starting the challenge. 请先登记再开始。" });
    return null;
  }
  return row;
}

async function requireAdmin(req, res) {
  const token = cookies(req).admin_session;
  if (!token) {
    json(res, 401, { error: "unauthorized", message: "Admin sign-in required." });
    return false;
  }
  const row = await db.get("SELECT token_hash, expires_at FROM admin_sessions WHERE token_hash = ? LIMIT 1", [sha256(token)]);
  if (!row || Date.parse(row.expires_at) < Date.now()) {
    json(res, 401, { error: "unauthorized", message: "Admin session expired." });
    return false;
  }
  return true;
}

const EVENT_TERMS_VERSION = "2026-12-19";

async function handleRegister(req, res) {
  const body = await readBody(req);
  const nick = phone.cleanName(body.nickname, "Nickname", 1, 24);
  if (!nick.ok) return json(res, 400, { error: "invalid_nickname", message: nick.error });
  const mobile = phone.normalizeMalaysianPhone(body.phone);
  if (!mobile.ok) return json(res, 400, { error: "invalid_phone", message: mobile.error });
  if (body.eventTermsAccepted !== true) {
    return json(res, 400, { error: "consent_required", message: "Please accept the Event Terms & Conditions and acknowledge the Privacy Notice." });
  }
  if (limited("register-phone:" + mobile.normalized, REGISTER_PHONE_LIMIT)) {
    json(res, 429, { error: "rate_limit", message: "This phone number was submitted too many times. Please wait and try again. 这个手机号提交太多次了，请稍后再试。" });
    return;
  }
  if (limited("register:" + clientIp(req), REGISTER_IP_LIMIT)) {
    json(res, 429, { error: "rate_limit", message: "Too many registration attempts. Please wait and try again. 登记太频繁，请稍后再试。" });
    return;
  }
  const now = new Date().toISOString();
  const playerId = newId("VIP-");
  const token = crypto.randomBytes(32).toString("hex");
  const marketing = body.marketingConsent === true ? 1 : 0;
  try {
    await db.run(
      "INSERT INTO players (id, full_name, nickname, phone_normalized, phone_display, session_hash, consent, consent_at, created_at, event_terms_accepted, event_terms_version, event_terms_accepted_at, marketing_consent, marketing_consent_at) VALUES (?, '', ?, ?, ?, ?, 0, ?, ?, 1, ?, ?, ?, ?)",
      [playerId, nick.value, mobile.normalized, mobile.display, sha256(token), now, now, EVENT_TERMS_VERSION, now, marketing, marketing === 1 ? now : null]
    );
  } catch (error) {
    if (db.isUniqueError(error)) {
      json(res, 409, { error: "duplicate_phone", message: "This phone number is already registered. Each player can join once. 这个手机号已经登记过了，每位玩家只能参加一次。" });
      return;
    }
    throw error;
  }
  json(res, 201, { nickname: nick.value }, {
    "Set-Cookie": setCookie(req, "vip_session", token, 60 * 60 * 24 * 7)
  });
}

async function handleStart(req, res) {
  const player = await requirePlayer(req, res);
  if (!player) return;
  const body = await readBody(req);
  const stage = body.stage === "warmup" || body.stage === "main" ? body.stage : "";
  if (!stage) return json(res, 400, { error: "invalid_stage", message: "Choose VIP WARM-UP or THE MAIN CHALLENGE." });
  const existingAttempt = await attemptFor(player.player_id, stage);
  if (!(existingAttempt && (existingAttempt.status === "in_progress" || existingAttempt.status === "completed")) && !(await stageOpen(stage))) {
    const message = stage === "warmup"
      ? "VIP WARM-UP is not open right now."
      : "THE MAIN CHALLENGE is not open yet. Stay tuned.";
    return json(res, 403, { error: "closed", message });
  }
  const started = await db.transaction(async () => {
    const row = await attemptFor(player.player_id, stage);
    if (row && row.status === "completed") return { completed: true, row: Object.assign({}, row, player) };
    if (row && row.status === "in_progress") return { row: Object.assign({}, row, player) };
    const round = stage === "warmup" ? quiz.buildWarmup() : quiz.buildRound();
    const startedAt = new Date().toISOString();
    const id = crypto.randomBytes(8).toString("hex");
    await db.run(
      "INSERT INTO attempts (id, player_id, token_hash, stage, status, started_at, round_json, answers_json, selection_json, current_index) VALUES (?, ?, ?, ?, 'in_progress', ?, ?, ?, ?, 0)",
      [id, player.player_id, crypto.randomBytes(16).toString("hex"), stage, startedAt, JSON.stringify(round), JSON.stringify(new Array(round.length).fill(null)), JSON.stringify(quiz.selectionOf(round))]
    );
    return { row: Object.assign({ id, stage, status: "in_progress", started_at: startedAt, round_json: JSON.stringify(round), current_index: 0 }, player) };
  });
  if (started.completed) {
    const row = Object.assign({}, started.row, player);
    if (row.stage === "main") row.place = await placeFor(row);
    return json(res, 409, { error: "completed", message: "You have already finished this challenge.", result: resultPayload(row) });
  }
  json(res, 200, stageSession(started.row, stage));
}

async function placeFor(row) {
  const ahead = await db.get(
    "SELECT COUNT(*) AS total FROM attempts WHERE stage = 'main' AND status = 'completed' AND (score > ? OR (score = ? AND elapsed_seconds < ?) OR (score = ? AND elapsed_seconds = ? AND completed_at < ?))",
    [row.score, row.score, row.elapsed_seconds, row.score, row.elapsed_seconds, row.completed_at]
  );
  return Number(ahead.total) + 1;
}

async function handleAnswer(req, res) {
  const player = await requirePlayer(req, res);
  if (!player) return;
  const body = await readBody(req);
  const stage = body.stage === "warmup" || body.stage === "main" ? body.stage : "main";
  const saved = await db.transaction(async () => {
    const row = await attemptFor(player.player_id, stage);
    if (!row || row.status !== "in_progress" || !row.round_json) return { error: "not_started", status: 409 };
    const round = JSON.parse(row.round_json);
    const index = Number(body.index);
    if (!Number.isInteger(index) || index < 0 || index >= round.length) return { error: "bad_index", status: 400 };
    if (index !== row.current_index) return { error: "out_of_order", status: 409 };
    const answers = JSON.parse(row.answers_json || "[]");
    const graded = quiz.gradeAnswer(round[index], body);
    answers[index] = { ok: !!graded.ok };
    const nextIndex = index + 1;
    if (nextIndex < round.length) {
      await db.run("UPDATE attempts SET answers_json = ?, current_index = ? WHERE id = ?", [JSON.stringify(answers), nextIndex, row.id]);
      return { graded, done: false };
    }
    const completedAt = new Date();
    const elapsed = Math.max(0, Math.round((completedAt.getTime() - Date.parse(row.started_at)) / 1000));
    const scored = quiz.scoreRound(round, answers);
    const rank = stage === "main" ? scored.rank : { id: "warmup", title: "VIP WARM-UP" };
    await db.run(
      "UPDATE attempts SET answers_json = ?, current_index = ?, status = 'completed', completed_at = ?, elapsed_seconds = ?, elapsed_display = ?, score = ?, easy_score = ?, hell_score = ?, song_score = ?, rank_title = ?, rank_id = ?, manual_score = 0, lucky_eligible = ? WHERE id = ?",
      [JSON.stringify(answers), round.length, completedAt.toISOString(), elapsed, quiz.formatElapsed(elapsed), scored.score, scored.breakdown.easy, scored.breakdown.hard, scored.breakdown.song, rank.title, rank.id, stage === "warmup" ? 1 : 0, row.id]
    );
    return {
      graded,
      done: true,
      result: {
        score: scored.score,
        easyScore: scored.breakdown.easy,
        hardScore: scored.breakdown.hard,
        songScore: scored.breakdown.song,
        breakdown: scored.breakdown,
        rankTitle: rank.title,
        rankId: rank.id,
        elapsedSeconds: elapsed,
        elapsedDisplay: quiz.formatElapsed(elapsed),
        startedAt: row.started_at,
        completedAt: completedAt.toISOString(),
        nickname: player.nickname,
        stage,
        whatsappUrl: stage === "main" ? whatsappLink(player, scored.score) : null
      }
    };
  });
  if (saved.error === "not_started") return json(res, 409, { error: "not_started", message: "Start the challenge before answering." });
  if (saved.error === "bad_index") return json(res, 400, { error: "bad_index", message: "That question cannot be submitted." });
  if (saved.error === "out_of_order") return json(res, 409, { error: "duplicate_or_skipped", message: "This question was already submitted." });
  if (saved.done && saved.result && saved.result.stage === "main") {
    saved.result.place = await placeFor({ score: saved.result.score, elapsed_seconds: saved.result.elapsedSeconds, completed_at: saved.result.completedAt });
  }
  json(res, 200, {
    correct: saved.graded.ok,
    correctIndex: saved.graded.correctIndex,
    correctText: saved.graded.correctText,
    done: saved.done,
    result: saved.result || null
  });
}

async function handlePlay(req, res) {
  const player = await requirePlayer(req, res);
  if (!player) return;
  const body = await readBody(req);
  const outcome = await db.transaction(async () => {
    const stage = body.stage === "warmup" || body.stage === "main" ? body.stage : "main";
    const row = await attemptFor(player.player_id, stage);
    if (!row || row.status !== "in_progress") return { error: 409 };
    const index = Number(body.index);
    if (index !== row.current_index) return { error: 409 };
    const round = JSON.parse(row.round_json || "[]");
    const question = round[index];
    if (!question || question.type !== "song") return { error: 400 };
    if ((question.playsUsed || 0) >= question.maxPlays) {
      return { allowed: false, playsUsed: question.playsUsed || 0, maxPlays: question.maxPlays };
    }
    question.playsUsed = (question.playsUsed || 0) + 1;
    await db.run("UPDATE attempts SET round_json = ? WHERE id = ?", [JSON.stringify(round), row.id]);
    return { allowed: true, playsUsed: question.playsUsed, maxPlays: question.maxPlays };
  });
  if (outcome.error) return json(res, outcome.error, { error: "play_rejected" });
  json(res, 200, outcome);
}

async function handleLeaderboard(res) {
  const rows = await db.all(
    "SELECT p.nickname AS nickname, a.score AS score, a.rank_title AS rank_title, a.elapsed_display AS elapsed_display, a.elapsed_seconds AS elapsed_seconds, a.completed_at AS completed_at FROM attempts a JOIN players p ON p.id = a.player_id WHERE a.stage = 'main' AND a.status = 'completed' ORDER BY a.score DESC, a.elapsed_seconds ASC, a.completed_at ASC"
  );
  const warmupRows = await db.all(
    "SELECT p.nickname AS nickname, a.score AS score, a.elapsed_display AS elapsed_display FROM attempts a JOIN players p ON p.id = a.player_id WHERE a.stage = 'warmup' AND a.status = 'completed' ORDER BY a.score DESC, a.elapsed_seconds ASC, a.completed_at ASC"
  );
  json(res, 200, {
    updatedAt: new Date().toISOString(),
    entries: rows.map((row, index) => ({
      place: index + 1,
      nickname: row.nickname,
      score: row.score,
      total: quiz.TOTAL_Q,
      ranking: row.rank_title,
      completionTime: row.elapsed_display
    })),
    warmup: warmupRows.map((row, index) => ({
      place: index + 1,
      nickname: row.nickname,
      score: row.score,
      total: 6,
      completionTime: row.elapsed_display
    }))
  });
}

async function handleAdminLogin(req, res) {
  if (!process.env.ADMIN_PASSWORD) {
    json(res, 503, { error: "not_configured", message: "Set ADMIN_PASSWORD on the server before using the dashboard." });
    return;
  }
  if (limited("login:" + clientIp(req), LOGIN_LIMIT)) {
    json(res, 429, { error: "rate_limit", message: "Too many sign-in attempts." });
    return;
  }
  const body = await readBody(req);
  const expected = Buffer.from(sha256(process.env.ADMIN_PASSWORD), "hex");
  const given = Buffer.from(sha256(String(body.password || "")), "hex");
  if (!crypto.timingSafeEqual(expected, given)) {
    json(res, 401, { error: "unauthorized", message: "Incorrect admin password." });
    return;
  }
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const expires = new Date(now.getTime() + 12 * 60 * 60 * 1000);
  await db.run("INSERT INTO admin_sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)", [sha256(token), now.toISOString(), expires.toISOString()]);
  await audit("admin_login", null, { ip: clientIp(req) });
  json(res, 200, { ok: true }, { "Set-Cookie": setCookie(req, "admin_session", token, 60 * 60 * 12) });
}

function adminSessionRef(req) {
  const token = cookies(req).admin_session;
  return token ? sha256(token).slice(0, 12) : null;
}

function playerSearch(q) {
  const text = String(q || "").trim();
  if (!text) return { clause: "", params: [] };
  const like = "%" + text.toLowerCase() + "%";
  const digits = text.replace(/\D/g, "");
  const parts = ["lower(p.full_name) LIKE ?", "lower(p.nickname) LIKE ?", "lower(p.phone_display) LIKE ?"];
  const params = [like, like, like];
  if (digits.length >= 4) {
    parts.push("p.phone_normalized LIKE ?");
    params.push("%" + digits + "%");
  }
  return { clause: "(" + parts.join(" OR ") + ")", params };
}

function adminFilters(query) {
  const where = [];
  const params = [];
  const search = playerSearch(query.q);
  if (search.clause) {
    where.push(search.clause);
    params.push(...search.params);
  }
  if (query.rank) {
    where.push("a.rank_title = ?");
    params.push(query.rank);
  }
  if (query.status) {
    where.push("a.status = ?");
    params.push(query.status);
  }
  let order = "p.created_at DESC";
  if (query.sort === "score") order = "CASE WHEN a.score IS NULL THEN 1 ELSE 0 END, a.score DESC, a.elapsed_seconds ASC";
  if (query.sort === "time") order = "CASE WHEN a.elapsed_seconds IS NULL THEN 1 ELSE 0 END, a.elapsed_seconds ASC, a.completed_at ASC";
  return { where: where.length ? "WHERE " + where.join(" AND ") : "", params, order };
}

const ADMIN_SELECT = `SELECT p.id AS player_id, p.full_name, p.nickname, p.phone_display, p.phone_normalized, p.consent, p.consent_at, p.created_at,
  a.stage, a.status, a.started_at, a.completed_at, a.elapsed_seconds, a.elapsed_display, a.score, a.easy_score, a.hell_score, a.song_score,
  a.rank_title, a.manual_score, a.prize_eligible, a.winner_status, a.contact_status, a.admin_notes,
  a.voucher_status, a.voucher_claimed_at, a.finalist_status, a.offline_result, a.is_champion,
  a.lucky_eligible, a.lucky_winner
  FROM players p LEFT JOIN attempts a ON a.player_id = p.id`;

async function handleAdminOverview(res) {
  const totals = await db.get("SELECT COUNT(*) AS total FROM players");
  const completed = await db.get("SELECT COUNT(*) AS total, MAX(score) AS highest FROM attempts WHERE stage = 'main' AND status = 'completed'");
  const warmupCompleted = await db.get("SELECT COUNT(*) AS total FROM attempts WHERE stage = 'warmup' AND status = 'completed'");
  const incomplete = await db.get("SELECT COUNT(*) AS total FROM players p WHERE NOT EXISTS (SELECT 1 FROM attempts a WHERE a.player_id = p.id AND a.stage = 'main' AND a.status = 'completed')");
  const fastest = await db.get("SELECT elapsed_seconds, elapsed_display, p.nickname FROM attempts a JOIN players p ON p.id = a.player_id WHERE a.stage = 'main' AND a.status = 'completed' ORDER BY elapsed_seconds ASC, completed_at ASC LIMIT 1");
  const ranks = await db.all("SELECT rank_title, COUNT(*) AS total FROM attempts WHERE stage = 'main' AND status = 'completed' GROUP BY rank_title");
  const recent = await db.all(ADMIN_SELECT + " ORDER BY p.created_at DESC LIMIT 8");
  const distribution = { PENDING: 0, "NEW FAN": 0, "REAL FAN": 0, "SENIOR VIP": 0, "TRUE VIP": 0 };
  ranks.forEach((row) => { if (row.rank_title) distribution[row.rank_title] = row.total; });
  json(res, 200, {
    totalRegistrations: Number(totals.total),
    completedQuizzes: Number(completed.total),
    warmupCompletions: Number(warmupCompleted.total),
    incompleteRegistrations: Number(incomplete.total),
    rankingDistribution: distribution,
    highestScore: completed.highest == null ? null : completed.highest,
    fastestCompletion: fastest ? { nickname: fastest.nickname, completionTime: fastest.elapsed_display, seconds: fastest.elapsed_seconds } : null,
    recent
  });
}

async function handleAdminPlayers(req, res) {
  const url = new URL(req.url, "http://localhost");
  const filters = adminFilters({
    q: url.searchParams.get("q") || "",
    rank: url.searchParams.get("rank") || "",
    status: url.searchParams.get("status") || "",
    sort: url.searchParams.get("sort") || "recent"
  });
  const rows = await db.all(ADMIN_SELECT + " " + filters.where + " ORDER BY " + filters.order + " LIMIT 500", filters.params);
  json(res, 200, { players: rows });
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  if (/[",\r\n]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
  return text;
}

const DIRECTORY_SELECT = `SELECT p.id AS player_id, p.nickname, p.phone_display, p.created_at, p.marketing_consent,
  w.status AS warmup_status, w.score AS warmup_score, w.started_at AS warmup_started_at, w.completed_at AS warmup_completed_at,
  w.elapsed_display AS warmup_time, w.lucky_eligible, w.lucky_winner,
  m.status AS main_status, m.score AS main_score, m.rank_title, m.elapsed_display, m.elapsed_seconds,
  m.started_at AS main_started_at, m.completed_at AS main_completed_at, m.voucher_status, m.voucher_claimed_at,
  m.finalist_status, m.offline_result, m.is_champion, m.admin_notes, m.contact_status
  FROM players p
  LEFT JOIN attempts w ON w.player_id = p.id AND w.stage = 'warmup'
  LEFT JOIN attempts m ON m.player_id = p.id AND m.stage = 'main'`;

function directoryFilters(query) {
  const where = [];
  const params = [];
  const search = playerSearch(query.q);
  if (search.clause) {
    where.push(search.clause);
    params.push(...search.params);
  }
  if (query.rank) {
    where.push("m.rank_title = ?");
    params.push(query.rank);
  }
  if (query.status === "pending") where.push("m.id IS NULL");
  else if (query.status) {
    where.push("m.status = ?");
    params.push(query.status);
  }
  let order = "p.created_at DESC";
  if (query.sort === "score") order = "CASE WHEN m.score IS NULL THEN 1 ELSE 0 END, m.score DESC, m.elapsed_seconds ASC";
  if (query.sort === "time") order = "CASE WHEN m.elapsed_seconds IS NULL THEN 1 ELSE 0 END, m.elapsed_seconds ASC, m.completed_at ASC";
  return { where: where.length ? "WHERE " + where.join(" AND ") : "", params, order };
}

function directoryPlayer(row) {
  const warmup = row.warmup_status ? {
    stage: "warmup",
    status: row.warmup_status,
    score: row.warmup_score,
    rank_title: row.warmup_status === "completed" ? "VIP WARM-UP" : null,
    elapsed_display: row.warmup_time,
    started_at: row.warmup_started_at,
    completed_at: row.warmup_completed_at,
    lucky_eligible: row.lucky_eligible,
    lucky_winner: row.lucky_winner,
    voucher_status: null,
    finalist_status: "none",
    offline_result: "",
    is_champion: 0,
    admin_notes: "",
    contact_status: "not_contacted"
  } : null;
  const main = row.main_status ? {
    stage: "main",
    status: row.main_status,
    score: row.main_score,
    rank_title: row.rank_title,
    elapsed_display: row.elapsed_display,
    started_at: row.main_started_at,
    completed_at: row.main_completed_at,
    voucher_status: row.voucher_status || "not_claimed",
    voucher_claimed_at: row.voucher_claimed_at,
    finalist_status: row.finalist_status || "none",
    offline_result: row.offline_result || "",
    is_champion: row.is_champion,
    admin_notes: row.admin_notes || "",
    contact_status: row.contact_status || "not_contacted",
    lucky_eligible: 0,
    lucky_winner: 0
  } : null;
  return {
    player_id: row.player_id,
    nickname: row.nickname,
    phone_display: row.phone_display,
    created_at: row.created_at,
    warmupStatus: row.warmup_status || "not_started",
    mainStatus: row.main_status || "not_started",
    score: row.main_status ? row.main_score : null,
    rank_title: row.rank_title || null,
    elapsed_display: row.elapsed_display || null,
    completed_at: row.main_completed_at || null,
    voucher_status: row.main_status === "completed" ? (row.voucher_status || "not_claimed") : null,
    voucher_claimed_at: row.voucher_claimed_at || null,
    eligible: row.main_status === "completed",
    marketingConsent: Number(row.marketing_consent) === 1,
    warmup,
    main
  };
}

async function handleDirectory(req, res) {
  const url = new URL(req.url, "http://localhost");
  const filters = directoryFilters({
    q: url.searchParams.get("q") || "",
    rank: url.searchParams.get("rank") || "",
    status: url.searchParams.get("status") || "",
    sort: url.searchParams.get("sort") || "recent"
  });
  const rows = await db.all(DIRECTORY_SELECT + " " + filters.where + " ORDER BY " + filters.order + " LIMIT 500", filters.params);
  json(res, 200, { players: rows.map(directoryPlayer) });
}

async function handleRankings(res) {
  const rows = await db.all(
    "SELECT p.nickname AS nickname, p.phone_display AS phone_display, a.score AS score, a.rank_title AS rank_title, a.elapsed_display AS elapsed_display, a.elapsed_seconds AS elapsed_seconds, a.completed_at AS completed_at FROM attempts a JOIN players p ON p.id = a.player_id WHERE a.stage = 'main' AND a.status = 'completed' ORDER BY a.score DESC, a.elapsed_seconds ASC, a.completed_at ASC LIMIT 10"
  );
  json(res, 200, {
    rankings: rows.map((row, index) => ({
      place: index + 1,
      nickname: row.nickname,
      phone: row.phone_display,
      score: row.score,
      total: quiz.TOTAL_Q,
      ranking: row.rank_title,
      completionTime: row.elapsed_display,
      completedAt: row.completed_at
    }))
  });
}

function voucherLabel(status) {
  return status === "claimed" ? "CLAIMED" : "PENDING";
}

function voucherFilter(status) {
  if (status === "claimed") return { clause: " AND a.voucher_status = 'claimed'", params: [] };
  if (status === "pending") return { clause: " AND (a.voucher_status IS NULL OR a.voucher_status != 'claimed')", params: [] };
  return { clause: "", params: [] };
}

const VOUCHER_SELECT = `SELECT p.id AS player_id, p.nickname AS nickname, p.phone_display AS phone_display, a.score AS score,
  a.completed_at AS completed_at, a.voucher_status AS voucher_status, a.voucher_claimed_at AS voucher_claimed_at
  FROM attempts a JOIN players p ON p.id = a.player_id
  WHERE a.stage = 'main' AND a.status = 'completed'`;

function voucherRow(row) {
  return {
    player_id: row.player_id,
    nickname: row.nickname,
    phone: row.phone_display,
    score: row.score,
    total: quiz.TOTAL_Q,
    completedAt: row.completed_at,
    voucherStatus: voucherLabel(row.voucher_status),
    claimedAt: row.voucher_claimed_at || null
  };
}

async function handleVouchers(req, res) {
  const url = new URL(req.url, "http://localhost");
  const filter = voucherFilter(url.searchParams.get("status") || "all");
  const rows = await db.all(VOUCHER_SELECT + filter.clause + " ORDER BY a.completed_at DESC", filter.params);
  json(res, 200, { vouchers: rows.map(voucherRow) });
}

async function handleVoucherExport(req, res) {
  const url = new URL(req.url, "http://localhost");
  const filter = voucherFilter(url.searchParams.get("status") || "all");
  const rows = await db.all(VOUCHER_SELECT + filter.clause + " ORDER BY a.completed_at DESC", filter.params);
  const header = ["Nickname", "Phone Number", "Score", "Completion Date", "Voucher Status", "Claim Date"];
  const lines = [header.join(",")];
  rows.forEach((row) => {
    const item = voucherRow(row);
    lines.push([
      item.nickname,
      item.phone,
      item.score + "/" + item.total,
      item.completedAt || "",
      item.voucherStatus,
      item.claimedAt || ""
    ].map(csvCell).join(","));
  });
  await audit("voucher_export", null, { rows: rows.length, status: url.searchParams.get("status") || "all", adminSession: adminSessionRef(req) });
  res.writeHead(200, {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": "attachment; filename=bigbang-vip-vouchers.csv",
    "Cache-Control": "no-store"
  });
  res.end("\uFEFF" + lines.join("\r\n"));
}

async function handleExport(res) {
  const rows = await db.all(ADMIN_SELECT + " ORDER BY p.created_at ASC");
  const header = ["Nickname", "Phone Number", "Stage", "Score", "Ranking", "Total Time", "Voucher", "Lucky Draw", "Lucky Winner", "Finalist", "Champion", "Registration Timestamp", "Completion Timestamp"];
  const lines = [header.join(",")];
  rows.forEach((row) => {
    const total = row.stage === "warmup" ? 6 : 10;
    lines.push([
      row.nickname,
      row.phone_display,
      row.stage || "",
      row.score == null ? "" : row.score + "/" + total,
      row.rank_title || "",
      row.elapsed_display || "",
      row.voucher_status || "",
      Number(row.lucky_eligible) === 1 ? "eligible" : "",
      Number(row.lucky_winner) === 1 ? "winner" : "",
      row.finalist_status || "",
      Number(row.is_champion) === 1 ? "yes" : "",
      row.created_at,
      row.completed_at || ""
    ].map(csvCell).join(","));
  });
  await audit("export", null, { rows: rows.length });
  res.writeHead(200, {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": "attachment; filename=bigbang-vip-registrations.csv",
    "Cache-Control": "no-store"
  });
  res.end("\uFEFF" + lines.join("\r\n"));
}

async function handlePrize(req, res, playerId) {
  const body = await readBody(req);
  const winnerStatus = ["none", "winner", "not_selected"].includes(body.winnerStatus) ? body.winnerStatus : null;
  const contactStatus = ["not_contacted", "contacted", "confirmed", "unreachable"].includes(body.contactStatus) ? body.contactStatus : null;
  if (winnerStatus == null || contactStatus == null || typeof body.prizeEligible !== "boolean") {
    json(res, 400, { error: "invalid_prize", message: "Prize fields are incomplete." });
    return;
  }
  const notes = String(body.notes || "").slice(0, 1000);
  const before = await db.get("SELECT prize_eligible, winner_status, contact_status, admin_notes FROM attempts WHERE player_id = ? LIMIT 1", [playerId]);
  if (!before) return json(res, 404, { error: "not_found" });
  await db.run(
    "UPDATE attempts SET prize_eligible = ?, winner_status = ?, contact_status = ?, admin_notes = ? WHERE player_id = ?",
    [body.prizeEligible ? 1 : 0, winnerStatus, contactStatus, notes, playerId]
  );
  await audit("prize_update", playerId, { before, after: { prizeEligible: body.prizeEligible, winnerStatus, contactStatus, notes } });
  json(res, 200, { ok: true });
}

async function handleResultChange(req, res) {
  json(res, 409, { error: "locked", message: "A completed score cannot be changed." });
}

async function eventState() {
  const warmup = await stageControl("warmup");
  const main = await stageControl("main");
  return {
    warmup: controlIsOpen(warmup),
    main: controlIsOpen(main),
    mainScheduled: !!(main && Number(main.use_schedule) === 1),
    mainOpensAt: main && main.opens_at ? main.opens_at : null
  };
}

async function handleEvent(req, res) {
  if (req.method === "GET") return json(res, 200, await eventState());
  const body = await readBody(req);
  const now = new Date().toISOString();
  for (const key of ["warmup", "main"]) {
    if (typeof body[key] !== "boolean") continue;
    const before = await stageControl(key);
    const open = body[key] ? 1 : 0;
    await db.run("UPDATE event_controls SET is_open = ?, use_schedule = CASE WHEN ? = 0 THEN 0 ELSE use_schedule END, opens_at = CASE WHEN ? = 0 THEN NULL ELSE opens_at END, updated_at = ? WHERE stage_key = ?", [open, open, open, now, key]);
    if (!before || Number(before.is_open) !== open || (open === 0 && Number(before.use_schedule) === 1)) {
      await audit(open ? "stage_open" : "stage_close", null, { stage: key });
    }
  }
  if (typeof body.mainOpensAt === "string" && body.mainOpensAt) {
    const at = Date.parse(body.mainOpensAt);
    if (!Number.isFinite(at)) return json(res, 400, { error: "invalid_time", message: "Choose a valid open time." });
    await db.run("UPDATE event_controls SET is_open = 0, use_schedule = 1, opens_at = ?, updated_at = ? WHERE stage_key = 'main'", [new Date(at).toISOString(), now]);
    await audit("stage_schedule", null, { stage: "main", opensAt: new Date(at).toISOString() });
  }
  if (body.clearSchedule === true) {
    await db.run("UPDATE event_controls SET use_schedule = 0, opens_at = NULL, updated_at = ? WHERE stage_key = 'main'", [now]);
    await audit("stage_schedule", null, { stage: "main", opensAt: null });
  }
  return json(res, 200, await eventState());
}

async function handleLucky(req, res, playerId) {
  const body = await readBody(req);
  const row = await db.get("SELECT id, status FROM attempts WHERE player_id = ? AND stage = 'warmup' LIMIT 1", [playerId]);
  if (!row || row.status !== "completed") return json(res, 409, { error: "not_eligible", message: "Only a completed VIP WARM-UP can be in the lucky draw." });
  const eligible = body.eligible === true ? 1 : 0;
  const winner = body.winner === true ? 1 : 0;
  await db.run("UPDATE attempts SET lucky_eligible = ?, lucky_winner = ? WHERE id = ?", [winner === 1 ? 1 : eligible, winner, row.id]);
  await audit("lucky_draw", playerId, { eligible: winner === 1 || eligible === 1, winner: winner === 1 });
  json(res, 200, { ok: true, eligible: winner === 1 || eligible === 1, winner: winner === 1 });
}

async function handleVoucher(req, res, playerId) {
  const body = await readBody(req);
  const row = await db.get("SELECT id, status, voucher_status FROM attempts WHERE player_id = ? AND stage = 'main' LIMIT 1", [playerId]);
  if (!row || row.status !== "completed") return json(res, 409, { error: "not_eligible", message: "Only a completed Main Challenge can have a voucher recorded." });
  if (body.claimed === true && row.voucher_status === "claimed") return json(res, 409, { error: "duplicate_claim", message: "This voucher is already recorded." });
  const status = body.claimed === true ? "claimed" : "not_claimed";
  const claimedAt = status === "claimed" ? new Date().toISOString() : null;
  await db.run("UPDATE attempts SET voucher_status = ?, voucher_claimed_at = ? WHERE id = ?", [status, claimedAt, row.id]);
  await audit("voucher_update", playerId, { status, claimedAt, adminSession: adminSessionRef(req) });
  json(res, 200, { ok: true, voucherStatus: status, claimedAt });
}

async function handleFinalist(req, res, playerId) {
  const body = await readBody(req);
  const status = ["none", "selected", "confirmed"].includes(body.finalistStatus) ? body.finalistStatus : "";
  if (!status) return json(res, 400, { error: "invalid_finalist", message: "Choose a finalist status." });
  const row = await db.get("SELECT id, status FROM attempts WHERE player_id = ? AND stage = 'main' LIMIT 1", [playerId]);
  if (!row || row.status !== "completed") return json(res, 409, { error: "not_completed", message: "Only a completed Main Challenge player can be a finalist." });
  if (status !== "none") {
    const count = await db.get("SELECT COUNT(*) AS total FROM attempts WHERE stage = 'main' AND finalist_status IN ('selected', 'confirmed') AND player_id != ?", [playerId]);
    if (Number(count.total) >= 10) return json(res, 409, { error: "finalist_limit", message: "Select no more than 10 finalists." });
  }
  await db.transaction(async () => {
    if (body.champion === true) await db.run("UPDATE attempts SET is_champion = 0, winner_status = 'none' WHERE stage = 'main' AND is_champion = 1");
    await db.run(
      "UPDATE attempts SET finalist_status = ?, offline_result = ?, is_champion = ?, prize_eligible = ?, winner_status = ? WHERE id = ?",
      [status, String(body.offlineResult || "").slice(0, 500), body.champion === true ? 1 : 0, body.champion === true ? 1 : 0, body.champion === true ? "winner" : "none", row.id]
    );
  });
  await audit(body.champion === true ? "champion_selected" : "finalist_update", playerId, { status, champion: body.champion === true });
  json(res, 200, { ok: true });
}

async function handleFinalistList(res) {
  const rows = await db.all(ADMIN_SELECT + " WHERE a.stage = 'main' AND a.status = 'completed' ORDER BY a.score DESC, a.elapsed_seconds ASC, a.completed_at ASC LIMIT 10");
  json(res, 200, { players: rows });
}

async function handleReset(req, res, playerId) {
  const body = await readBody(req);
  const stage = body.stage === "warmup" || body.stage === "main" ? body.stage : "main";
  const before = await db.get("SELECT status, score, rank_title, elapsed_display FROM attempts WHERE player_id = ? AND stage = ? LIMIT 1", [playerId, stage]);
  if (!before) return json(res, 404, { error: "not_found" });
  await db.run("DELETE FROM attempts WHERE player_id = ? AND stage = ?", [playerId, stage]);
  await audit("registration_reset", playerId, { stage, previousStatus: before.status, previousScore: before.score, previousRank: before.rank_title, previousTime: before.elapsed_display });
  json(res, 200, { ok: true });
}

async function handleAudit(res) {
  const rows = await db.all("SELECT id, created_at, action, player_id, detail FROM audit_log ORDER BY created_at DESC LIMIT 200");
  json(res, 200, { entries: rows.map((row) => Object.assign({}, row, { detail: JSON.parse(row.detail || "{}") })) });
}

function contentType(file) {
  const ext = path.extname(file).toLowerCase();
  const types = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".mp3": "audio/mpeg",
    ".txt": "text/plain; charset=utf-8",
    ".ico": "image/x-icon"
  };
  return types[ext] || "application/octet-stream";
}

function serveStatic(req, res) {
  const url = new URL(req.url, "http://localhost");
  let rel = decodeURIComponent(url.pathname);
  if (rel === "/") rel = "/index.html";
  if (rel === "/bigbang-vip-terms") rel = "/bigbang-vip-terms.html";
  if (rel === "/privacy-notice") rel = "/privacy-notice.html";
  if (rel.split("/").some((part) => part.startsWith("."))) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const cleaned = rel.replace(/^\/+/, "");
  if (/^(server|data|node_modules|tools)(\/|$)/i.test(cleaned) || /^(audio\/song_bank\.json|audio\/manifest\.json)$/i.test(cleaned)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const file = path.resolve(ROOT, cleaned);
  if (!file.startsWith(ROOT)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": contentType(file), "Cache-Control": "no-cache" });
    fs.createReadStream(file).pipe(res);
  });
}

async function route(req, res) {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "POST" && !sameOrigin(req)) {
    json(res, 403, { error: "forbidden", message: "Cross-origin request blocked." });
    return;
  }
  if (url.pathname === "/api/register" && req.method === "POST") return handleRegister(req, res);
  if (url.pathname === "/api/session" && req.method === "GET") {
    const player = await playerByToken(cookies(req).vip_session);
    if (!player) {
      return json(res, 200, {
        registered: false,
        serverNow: new Date().toISOString(),
        warmupOpen: await stageOpen("warmup"),
        mainOpen: await stageOpen("main")
      });
    }
    const warmup = await attemptFor(player.player_id, "warmup");
    const main = await attemptFor(player.player_id, "main");
    if (main && main.status === "completed") main.place = await placeFor(main);
    const mainControl = await stageControl("main");
    json(res, 200, {
      registered: true,
      nickname: player.nickname,
      phoneDisplay: player.phone_display,
      serverNow: new Date().toISOString(),
      warmupOpen: await stageOpen("warmup"),
      mainOpen: controlIsOpen(mainControl),
      mainOpensAt: mainControl && Number(mainControl.use_schedule) === 1 ? mainControl.opens_at : null,
      warmup: stageSession(warmup ? Object.assign({}, warmup, player) : null, "warmup"),
      main: stageSession(main ? Object.assign({}, main, player) : null, "main")
    });
    return;
  }
  if (url.pathname === "/api/attempt/start" && req.method === "POST") return handleStart(req, res);
  if (url.pathname === "/api/attempt/answer" && req.method === "POST") return handleAnswer(req, res);
  if (url.pathname === "/api/attempt/play" && req.method === "POST") return handlePlay(req, res);
  if (url.pathname === "/api/leaderboard" && req.method === "GET") return handleLeaderboard(res);
  if (url.pathname === "/api/admin/login" && req.method === "POST") return handleAdminLogin(req, res);
  if (url.pathname.startsWith("/api/admin/")) {
    const allowed = await requireAdmin(req, res);
    if (!allowed) return;
    if (url.pathname === "/api/admin/overview" && req.method === "GET") return handleAdminOverview(res);
    if (url.pathname === "/api/admin/players" && req.method === "GET") return handleAdminPlayers(req, res);
    if (url.pathname === "/api/admin/export.csv" && req.method === "GET") return handleExport(res);
    if (url.pathname === "/api/admin/directory" && req.method === "GET") return handleDirectory(req, res);
    if (url.pathname === "/api/admin/rankings" && req.method === "GET") return handleRankings(res);
    if (url.pathname === "/api/admin/vouchers" && req.method === "GET") return handleVouchers(req, res);
    if (url.pathname === "/api/admin/vouchers.csv" && req.method === "GET") return handleVoucherExport(req, res);
    if (url.pathname === "/api/admin/audit" && req.method === "GET") return handleAudit(res);
    if (url.pathname === "/api/admin/event" && (req.method === "GET" || req.method === "POST")) return handleEvent(req, res);
    if (url.pathname === "/api/admin/finalists" && req.method === "GET") return handleFinalistList(res);
    const prize = url.pathname.match(/^\/api\/admin\/players\/([^/]+)\/prize$/);
    if (prize && req.method === "POST") return handlePrize(req, res, decodeURIComponent(prize[1]));
    const result = url.pathname.match(/^\/api\/admin\/players\/([^/]+)\/result$/);
    if (result && req.method === "POST") return handleResultChange(req, res, decodeURIComponent(result[1]));
    const reset = url.pathname.match(/^\/api\/admin\/players\/([^/]+)\/reset$/);
    if (reset && req.method === "POST") return handleReset(req, res, decodeURIComponent(reset[1]));
    const lucky = url.pathname.match(/^\/api\/admin\/players\/([^/]+)\/lucky$/);
    if (lucky && req.method === "POST") return handleLucky(req, res, decodeURIComponent(lucky[1]));
    const voucher = url.pathname.match(/^\/api\/admin\/players\/([^/]+)\/voucher$/);
    if (voucher && req.method === "POST") return handleVoucher(req, res, decodeURIComponent(voucher[1]));
    const finalist = url.pathname.match(/^\/api\/admin\/players\/([^/]+)\/finalist$/);
    if (finalist && req.method === "POST") return handleFinalist(req, res, decodeURIComponent(finalist[1]));
    json(res, 404, { error: "not_found" });
    return;
  }
  if (url.pathname.startsWith("/api/")) {
    json(res, 404, { error: "not_found" });
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405);
    res.end("Method not allowed");
    return;
  }
  serveStatic(req, res);
}

function createServer() {
  return http.createServer((req, res) => {
    route(req, res).catch((error) => {
      if (error.status) return json(res, error.status, { error: "bad_request", message: error.message });
      console.error(error);
      if (!res.headersSent) json(res, 500, { error: "server_error", message: "Something went wrong. Please try again." });
    });
  });
}

async function start(port) {
  if (process.env.RENDER && !process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required on Render. Refusing to start with local SQLite.");
  }
  if (process.env.DATABASE_URL && !process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET is required when DATABASE_URL is set.");
  }
  await db.init();
  const server = createServer();
  const listenPort = port === undefined ? PORT : port;
  await new Promise((resolve) => server.listen(listenPort, "0.0.0.0", resolve));
  return server;
}

if (require.main === module) {
  start(PORT).then((server) => {
    const address = server.address();
    console.log("BIGBANG VIP Challenge listening on http://localhost:" + address.port);
  }).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = { start, createServer };
