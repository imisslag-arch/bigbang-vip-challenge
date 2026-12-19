"use strict";

const http = require("http");
const os = require("os");
const path = require("path");

process.env.DB_FILE = path.join(os.tmpdir(), "vip-warmup-board-" + Date.now() + ".sqlite");
process.env.DATABASE_URL = "";
process.env.ADMIN_PASSWORD = "booth-admin-test";
process.env.SESSION_SECRET = "warmup-board-secret";
process.env.RATE_LIMIT_REGISTER = "1000";

const { start } = require("../server/index");
const db = require("../server/db");

let base = "";
const failures = [];

function assert(condition, message) {
  if (!condition) failures.push(message);
  else console.log("ok: " + message);
}

function request(method, urlPath, { body, cookie } = {}) {
  const target = new URL(urlPath, base);
  const payload = body == null ? null : Buffer.from(JSON.stringify(body));
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: target.hostname,
      port: target.port,
      path: target.pathname,
      method,
      headers: Object.assign(
        payload ? { "Content-Type": "application/json", "Content-Length": payload.length } : {},
        cookie ? { Cookie: cookie } : {}
      )
    }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        let json = null;
        try { json = text ? JSON.parse(text) : null; } catch (error) { json = null; }
        resolve({ status: res.statusCode, json, setCookie: res.headers["set-cookie"] || [] });
      });
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function cookieFrom(response) {
  return response.setCookie.map((item) => item.split(";")[0]).join("; ");
}

async function register(nickname, phone) {
  return request("POST", "/api/register", { body: { nickname, phone, eventTermsAccepted: true, marketingConsent: false } });
}

async function play(cookie, correctCount, stage) {
  const started = await request("POST", "/api/attempt/start", { cookie, body: { stage } });
  if (started.status !== 200) return started;
  const token = decodeURIComponent(cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith("vip_session=")).slice("vip_session=".length));
  const tokenHash = require("crypto").createHash("sha256").update(token).digest("hex");
  const player = await db.get("SELECT id FROM players WHERE session_hash = ?", [tokenHash]);
  const round = JSON.parse((await db.get("SELECT round_json FROM attempts WHERE player_id = ? AND stage = ? LIMIT 1", [player.id, stage])).round_json);
  let last = null;
  for (let index = 0; index < round.length; index++) {
    const question = round[index];
    const correct = index < correctCount;
    const body = question.type === "mc"
      ? { stage, index, choice: correct ? question.correct : (question.correct + 1) % question.options.length }
      : { stage, index, text: correct ? question.title : "definitely-wrong" };
    last = await request("POST", "/api/attempt/answer", { cookie, body });
    if (last.status !== 200) return last;
  }
  return last;
}

(async () => {
  if (process.env.DATABASE_URL) throw new Error("refusing to use a configured database");
  const server = await start(0);
  base = "http://127.0.0.1:" + server.address().port;

  const players = [
    ["WarmAce", "014-740 0001", 6],
    ["WarmFast", "014-740 0002", 4],
    ["WarmSlow", "014-740 0003", 4],
    ["WarmEarly", "014-740 0004", 4]
  ];
  const cookies = {};
  for (const [nickname, phone, score] of players) {
    const created = await register(nickname, phone);
    cookies[nickname] = cookieFrom(created);
    const played = await play(cookies[nickname], score, "warmup");
    assert(created.status === 201 && played.status === 200 && played.json.result.score === score, nickname + " completes warm-up with score " + score);
  }

  const unfinished = await register("WarmOpen", "014-740 0005");
  const unfinishedCookie = cookieFrom(unfinished);
  const started = await request("POST", "/api/attempt/start", { cookie: unfinishedCookie, body: { stage: "warmup" } });
  assert(started.status === 200 && started.json.status === "in_progress", "an unfinished warm-up stays in progress");

  await db.run("UPDATE attempts SET elapsed_seconds = 20, elapsed_display = '00:20', completed_at = '2026-12-19T02:00:00.000Z' WHERE stage = 'warmup' AND player_id = (SELECT id FROM players WHERE nickname = 'WarmAce')");
  await db.run("UPDATE attempts SET elapsed_seconds = 30, elapsed_display = '00:30', completed_at = '2026-12-19T02:00:03.000Z' WHERE stage = 'warmup' AND player_id = (SELECT id FROM players WHERE nickname = 'WarmFast')");
  await db.run("UPDATE attempts SET elapsed_seconds = 40, elapsed_display = '00:40', completed_at = '2026-12-19T02:00:01.000Z' WHERE stage = 'warmup' AND player_id = (SELECT id FROM players WHERE nickname = 'WarmSlow')");
  await db.run("UPDATE attempts SET elapsed_seconds = 30, elapsed_display = '00:30', completed_at = '2026-12-19T02:00:02.000Z' WHERE stage = 'warmup' AND player_id = (SELECT id FROM players WHERE nickname = 'WarmEarly')");

  const board = await request("GET", "/api/leaderboard");
  const warmupNames = (board.json.warmup || []).map((row) => row.nickname);
  assert(board.status === 200 && warmupNames.join(",") === "WarmAce,WarmEarly,WarmFast,WarmSlow", "warm-up leaderboard order is score, then time, then earlier finish");
  assert(board.json.warmup.every((row) => row.total === 6 && row.nickname && row.completionTime && row.phone == null), "warm-up rows show nickname, score out of 6, and time only");
  assert(!warmupNames.includes("WarmOpen"), "an unfinished warm-up does not appear");
  assert((board.json.entries || []).length === 0, "warm-up results do not enter the main challenge ranking");

  const login = await request("POST", "/api/admin/login", { body: { password: process.env.ADMIN_PASSWORD } });
  const adminCookie = cookieFrom(login);
  await request("POST", "/api/admin/event", { cookie: adminCookie, body: { main: true } });
  const mainPlayer = await register("MainOnly", "014-740 0006");
  const mainPlayed = await play(cookieFrom(mainPlayer), 2, "main");
  const afterMain = await request("GET", "/api/leaderboard");
  const top = await request("GET", "/api/admin/rankings", { cookie: adminCookie });
  const vouchers = await request("GET", "/api/admin/vouchers", { cookie: adminCookie });
  assert(mainPlayed.status === 200 && afterMain.json.entries.map((row) => row.nickname).join(",") === "MainOnly", "main ranking contains only the completed main attempt");
  assert(top.json.rankings.map((row) => row.nickname).join(",") === "MainOnly", "admin top 10 ignores warm-up scores");
  assert(vouchers.json.vouchers.length === 1 && vouchers.json.vouchers[0].nickname === "MainOnly", "warm-up completion does not create a voucher");
  assert(afterMain.json.warmup.map((row) => row.nickname).join(",") === "WarmAce,WarmEarly,WarmFast,WarmSlow", "warm-up leaderboard stays separate after a main result");

  const page = await request("GET", "/leaderboard.html");
  assert(page.status === 200, "leaderboard page is served");

  server.close();
  if (failures.length) {
    failures.forEach((message) => console.error("FAIL: " + message));
    process.exitCode = 1;
  }
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
