"use strict";

const http = require("http");
const os = require("os");
const path = require("path");

process.env.DB_FILE = path.join(os.tmpdir(), "vip-register-burst-" + Date.now() + ".sqlite");
process.env.DATABASE_URL = "";
process.env.ADMIN_PASSWORD = "booth-admin-test";
process.env.SESSION_SECRET = "register-burst-secret";
delete process.env.RATE_LIMIT_REGISTER;
delete process.env.RATE_LIMIT_REGISTER_PHONE;

const { start } = require("../server/index");
const db = require("../server/db");

let base = "";
const failures = [];

function assert(condition, message) {
  if (!condition) failures.push(message);
  else console.log("ok: " + message);
}

function request(method, urlPath, body) {
  const target = new URL(urlPath, base);
  const payload = body == null ? null : Buffer.from(JSON.stringify(body));
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: target.hostname,
      port: target.port,
      path: target.pathname,
      method,
      headers: payload ? { "Content-Type": "application/json", "Content-Length": payload.length } : {}
    }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        let json = null;
        try { json = text ? JSON.parse(text) : null; } catch (error) { json = null; }
        resolve({ status: res.statusCode, json });
      });
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function phoneFor(n) {
  return "014-730 " + String(n).padStart(4, "0");
}

function registration(nickname, phone, extra) {
  return request("POST", "/api/register", Object.assign({
    nickname,
    phone,
    eventTermsAccepted: true,
    marketingConsent: false
  }, extra || {}));
}

(async () => {
  if (process.env.DATABASE_URL) throw new Error("refusing to use a configured database");
  const server = await start(0);
  base = "http://127.0.0.1:" + server.address().port;
  const burst = await Promise.all(Array.from({ length: 50 }, (_, index) => {
    const number = index + 1;
    return registration("TEST_LOAD_" + String(number).padStart(3, "0"), phoneFor(number), { marketingConsent: number % 2 === 0 });
  }));
  const created = burst.filter((item) => item.status === 201).length;
  const blocked = burst.filter((item) => item.status === 429).length;
  assert(created === 50 && blocked === 0, "50 registrations from one address succeed (" + created + " created, " + blocked + " rate-limited)");

  const duplicate = await registration("TEST_LOAD_DUP", phoneFor(1));
  assert(duplicate.status === 409 && duplicate.json.error === "duplicate_phone", "duplicate phone is rejected");
  const badPhone = await registration("TEST_LOAD_BAD", "12345");
  assert(badPhone.status === 400 && badPhone.json.error === "invalid_phone", "invalid phone is rejected");
  const badName = await registration("", phoneFor(90));
  assert(badName.status === 400 && badName.json.error === "invalid_nickname", "empty nickname is rejected");
  const noConsent = await request("POST", "/api/register", { nickname: "TEST_LOAD_NO", phone: phoneFor(91), marketingConsent: true });
  assert(noConsent.status === 400 && noConsent.json.error === "consent_required", "missing event consent is rejected");

  const repeats = [];
  for (let attempt = 0; attempt < 9; attempt++) repeats.push(await registration("TEST_LOAD_REPEAT", phoneFor(99)));
  assert(repeats[0].status === 201 && repeats.slice(1, 8).every((item) => item.status === 409) && repeats[8].status === 429, "the same phone can be corrected a few times, then further repeats are limited");
  const afterRepeat = await registration("TEST_LOAD_AFTER", phoneFor(92));
  assert(afterRepeat.status === 201, "a different phone still registers after one phone is limited");

  const logins = [];
  for (let attempt = 0; attempt < 9; attempt++) logins.push(await request("POST", "/api/admin/login", { password: "wrong-password" }));
  assert(logins.slice(0, 8).every((item) => item.status === 401) && logins[8].status === 429, "admin sign-in limiting remains active");

  const rows = await db.all("SELECT phone_normalized, COUNT(*) AS total FROM players GROUP BY phone_normalized HAVING COUNT(*) > 1");
  const stored = await db.get("SELECT COUNT(*) AS total FROM players");
  const consented = await db.get("SELECT COUNT(*) AS total FROM players WHERE event_terms_accepted = 1");
  assert(rows.length === 0 && Number(stored.total) === 52 && Number(consented.total) === 52, "52 unique consented players and no duplicate phones");
  server.close();
  if (failures.length) {
    failures.forEach((message) => console.error("FAIL: " + message));
    process.exitCode = 1;
  }
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
