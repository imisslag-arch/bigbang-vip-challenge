"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");

const dbFile = path.join(os.tmpdir(), "vip-test-" + Date.now() + ".sqlite");
process.env.DB_FILE = dbFile;
process.env.ADMIN_PASSWORD = "booth-admin-test";
process.env.SESSION_SECRET = "test-session-secret";
process.env.RATE_LIMIT_REGISTER = "1000";
process.env.DATABASE_URL = "";

const { start } = require("../server/index");
const db = require("../server/db");

let base = "";
let failures = 0;
let checkedQuestionAdvance = false;

function assert(condition, message) {
  if (!condition) {
    failures += 1;
    console.error("FAIL: " + message);
  } else {
    console.log("ok: " + message);
  }
}

function request(method, urlPath, { body, cookie } = {}) {
  const target = new URL(urlPath, base);
  return new Promise((resolve, reject) => {
    const payload = body == null ? null : Buffer.from(JSON.stringify(body));
    const req = http.request({
      hostname: target.hostname,
      port: target.port,
      path: target.pathname + target.search,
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
        try { json = JSON.parse(text); } catch (error) { json = null; }
        const setCookie = res.headers["set-cookie"] || [];
        resolve({ status: res.statusCode, json, text, setCookie });
      });
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function cookieFrom(response) {
  const raw = response.setCookie.map((item) => item.split(";")[0]).join("; ");
  return raw;
}

async function register(phoneNumber, nickname, extra) {
  return request("POST", "/api/register", { body: Object.assign({ nickname, phone: phoneNumber, eventTermsAccepted: true }, extra || {}) });
}

async function playerId(phoneNumber) {
  const mobile = require("../server/phone").normalizeMalaysianPhone(phoneNumber);
  const row = await db.get("SELECT id FROM players WHERE phone_normalized = ?", [mobile.normalized]);
  return row && row.id;
}

async function play(cookie, correctCount, stage) {
  stage = stage || "main";
  const started = await request("POST", "/api/attempt/start", { cookie, body: { stage, elapsedSeconds: 99999, score: 21 } });
  if (started.status !== 200) return started;
  const token = decodeURIComponent(cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith("vip_session=")).slice("vip_session=".length));
  const tokenHash = require("crypto").createHash("sha256").update(token).digest("hex");
  const player = await db.get("SELECT id FROM players WHERE session_hash = ?", [tokenHash]);
  const round = JSON.parse((await db.get("SELECT round_json FROM attempts WHERE player_id = ? AND stage = ? LIMIT 1", [player.id, stage])).round_json);
  const total = round.length;
  let last = null;
  for (let index = 0; index < total; index++) {
    const question = round[index];
    const correct = index < correctCount;
    const body = question.type === "mc"
      ? { stage, index, choice: correct ? question.correct : (question.correct + 1) % question.options.length, score: 21, elapsedSeconds: 1 }
      : { stage, index, text: correct ? question.title : "definitely-wrong", score: 21, elapsedSeconds: 1 };
    last = await request("POST", "/api/attempt/answer", { cookie, body });
    if (last.status !== 200) return last;
    if (stage === "main" && !checkedQuestionAdvance && index === 0) {
      checkedQuestionAdvance = true;
      const mid = await request("GET", "/api/session", { cookie });
      assert(mid.json.main.startedAt === started.json.startedAt && mid.json.main.index === 1, "question 2 keeps the original timer");
    }
  }
  return last;
}

async function main() {
  const server = await start(0);
  base = "http://127.0.0.1:" + server.address().port;
  const index = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert(index.includes("drawShareCard") && index.includes("result-sheet"), "accepted result card and story canvas remain");
  assert(index.includes("makeShareFile") && index.includes("shareImageToIg") && index.includes("downloadShareBlob"), "Instagram share and download functions remain");
  assert(!index.includes("const BANK="), "answer key is not shipped in the public page");
  assert(!index.includes("startTimer") && !index.includes("TIME LEFT"), "the page has no per-question or 10-minute countdown");
  const quiz = require("../server/quiz");
  assert(quiz.BANK.easy.length === 15 && quiz.BANK.hard.length === 15, "the MC bank has 15 easy and 15 hard questions");
  assert(quiz.RANK_NAMES.join(",") === "NEW FAN,REAL FAN,SENIOR VIP,TRUE VIP", "the four tier names are unchanged");
  assert([0, 3].every((score) => quiz.rankFor(score).title === "NEW FAN"), "0 and 3 are NEW FAN");
  assert([4, 6].every((score) => quiz.rankFor(score).title === "REAL FAN"), "4 and 6 are REAL FAN");
  assert([7, 8].every((score) => quiz.rankFor(score).title === "SENIOR VIP"), "7 and 8 are SENIOR VIP");
  assert([9, 10].every((score) => quiz.rankFor(score).title === "TRUE VIP"), "9 and 10 are TRUE VIP");
  const warmupRound = quiz.buildWarmup();
  assert(warmupRound.map((question) => question.id).join(",") === "E01,E02,E03,E04,E05,bang_bang_bang", "warm-up is five fixed questions plus one fixed easy song");
  assert(warmupRound[5].playSeconds === 3 && warmupRound[5].maxPlays === 3 && warmupRound[5].type === "song", "the warm-up song is a 3-second clip with 3 plays");
  assert(index.includes("JOIN THE CHALLENGE") && index.includes("VIP WARM-UP") && index.includes("VIP WARM-UP COMPLETED!"), "public stage names and warm-up result are on the page");
  assert(!index.includes("FULL NAME") && !index.includes("id=\"regName\""), "registration does not ask for a full name");
  const missingAudio = [];
  quiz.SONG_BANK.filter((song) => song.difficulty === "EASY" || song.difficulty === "HARD").forEach((song) => {
    const key = song.difficulty === "EASY" ? "file3" : "file2";
    ["C1", "C2"].forEach((section) => {
      const rel = song.sections[section][key];
      const full = path.join(__dirname, "..", rel);
      if (!rel || !fs.existsSync(full) || fs.statSync(full).size < 1000) missingAudio.push(song.songId + " " + section + " " + key);
    });
  });
  assert(missingAudio.length === 0, "easy 3-second and hard 2-second clips exist");
  const selections = new Set();
  const songSelections = new Set();
  let badGames = 0;
  for (let game = 0; game < 100; game++) {
    const round = quiz.buildRound();
    const mc = round.filter((question) => question.type === "mc");
    const songs = round.filter((question) => question.type === "song");
    const mcIds = mc.map((question) => question.id);
    const songIds = songs.map((question) => question.songId);
    const easySongs = songs.filter((question) => question.songLevel === "easy" && question.playSeconds === 3 && question.maxPlays === 3 && question.file.indexOf("/3s/") > 0);
    const hardSongs = songs.filter((question) => question.songLevel === "hard" && question.playSeconds === 2 && question.maxPlays === 2 && question.file.indexOf("/2s/") > 0);
    if (round.length !== 10 || mc.filter((question) => question.phase === "easy").length !== 2 || mc.filter((question) => question.phase === "hard").length !== 3 || easySongs.length !== 3 || hardSongs.length !== 2 || new Set(mcIds).size !== 5 || new Set(songIds).size !== 5) badGames += 1;
    selections.add(mcIds.slice().sort().join(","));
    songSelections.add(songIds.slice().sort().join(","));
  }
  assert(badGames === 0 && selections.size > 1 && songSelections.size > 1, "100 games select 2 easy + 3 hard MC and 3 easy + 2 hard songs without duplicates");

  const termsPage = await request("GET", "/bigbang-vip-terms");
  const privacyPage = await request("GET", "/privacy-notice");
  assert(termsPage.status === 200 && termsPage.text.includes("Event Terms") && termsPage.text.includes("vivo X500 Pro Max") && termsPage.text.includes("[COMPANY REGISTRATION NUMBER]"), "event terms page is published");
  assert(privacyPage.status === 200 && privacyPage.text.includes("Privacy Notice") && privacyPage.text.includes("[PRIVACY CONTACT EMAIL]") && privacyPage.text.includes("marketing"), "privacy notice page is published");
  const noConsent = await request("POST", "/api/register", { body: { nickname: "NoTerms", phone: "012-700 1001", marketingConsent: true } });
  const noConsentRow = await db.get("SELECT id FROM players WHERE nickname = ?", ["NoTerms"]);
  assert(noConsent.status === 400 && noConsent.json.error === "consent_required" && !noConsentRow, "registration without event consent is blocked");
  const optedIn = await register("012-700 1002", "OptedIn", { marketingConsent: true });
  const optedRow = await db.get("SELECT event_terms_accepted, event_terms_version, event_terms_accepted_at, marketing_consent, marketing_consent_at FROM players WHERE nickname = ?", ["OptedIn"]);
  assert(optedIn.status === 201 && Number(optedRow.event_terms_accepted) === 1 && optedRow.event_terms_version === "2026-12-19" && optedRow.event_terms_accepted_at && Number(optedRow.marketing_consent) === 1 && optedRow.marketing_consent_at, "registration stores event consent and marketing opt-in");
  const declined = await register("012-700 1003", "NoMarketing", { marketingConsent: false });
  const declinedRow = await db.get("SELECT event_terms_accepted, marketing_consent, marketing_consent_at FROM players WHERE nickname = ?", ["NoMarketing"]);
  assert(declined.status === 201 && Number(declinedRow.event_terms_accepted) === 1 && Number(declinedRow.marketing_consent) === 0 && !declinedRow.marketing_consent_at, "declining marketing still registers");
  const legacyStamp = new Date().toISOString();
  await db.run("INSERT INTO players (id, full_name, nickname, phone_normalized, phone_display, session_hash, consent, consent_at, created_at) VALUES ('VIP-LEGACY', '', 'LegacyFan', '60127001004', '012-700 1004', 'legacy-hash', 0, ?, ?)", [legacyStamp, legacyStamp]);
  const legacy = await db.get("SELECT marketing_consent, event_terms_accepted, nickname FROM players WHERE id = ?", ["VIP-LEGACY"]);
  assert(legacy && legacy.nickname === "LegacyFan" && Number(legacy.marketing_consent) === 0 && Number(legacy.event_terms_accepted) === 0, "an existing player stays accessible and is not opted in");
  const badPhone = await register("12345", "BadPhone");
  assert(badPhone.status === 400 && badPhone.json.error === "invalid_phone", "invalid phone is rejected");
  const foreignPhone = await register("+1 415 555 2671", "Foreign");
  assert(foreignPhone.status === 400, "non-Malaysian phone is rejected");

  const first = await register("012-345 6789", "SameNick");
  const firstId = await playerId("012-345 6789");
  assert(first.status === 201 && first.json.nickname === "SameNick" && String(firstId).startsWith("VIP-"), "valid registration creates a player");
  const stored = await db.get("SELECT phone_normalized, phone_display, full_name FROM players WHERE id = ?", [firstId]);
  assert(stored.phone_normalized === "60123456789" && stored.phone_display === "012-345 6789" && stored.full_name === "", "phone is normalized and no full name is stored");
  const samePhone = await register("+60 12 345 6789", "OtherNick");
  assert(samePhone.status === 409 && samePhone.json.error === "duplicate_phone", "equivalent phone formats cannot register twice");
  const compact = await register("60123456789", "ThirdNick");
  assert(compact.status === 409, "already normalized phone cannot register twice");
  const secondNick = await register("011-2345 6789", "SameNick");
  assert(secondNick.status === 201, "duplicate nicknames are allowed");

  const hidden = await request("GET", "/api/leaderboard");
  assert(!JSON.stringify(hidden.json).includes("60123456789") && !JSON.stringify(hidden.json).includes("012-345"), "public leaderboard hides phone numbers");

  const cookie = cookieFrom(first);
  const locked = await request("POST", "/api/attempt/start", { cookie, body: { stage: "main" } });
  assert(locked.status === 403, "the main challenge stays closed until an admin opens it");
  const warmup = await request("POST", "/api/attempt/start", { cookie, body: { stage: "warmup" } });
  assert(warmup.status === 200 && warmup.json.questions.length === 6 && warmup.json.questions.slice(0, 5).map((question) => question.id).join(",") === "E01,E02,E03,E04,E05" && warmup.json.questions[5].type === "song" && warmup.json.questions[5].playSeconds === 3, "warm-up serves the same five questions and one easy song");
  const warmupAgain = await request("POST", "/api/attempt/start", { cookie, body: { stage: "warmup" } });
  assert(warmupAgain.json.startedAt === warmup.json.startedAt, "refreshing warm-up does not create a new attempt");
  const warmRound = JSON.parse((await db.get("SELECT round_json FROM attempts WHERE player_id = ? AND stage = 'warmup'", [firstId])).round_json);
  let warmupResult = null;
  for (let index = 0; index < warmRound.length; index++) {
    const question = warmRound[index];
    const body = question.type === "song"
      ? { stage: "warmup", index, text: question.title }
      : { stage: "warmup", index, choice: question.correct };
    warmupResult = await request("POST", "/api/attempt/answer", { cookie, body });
  }
  const lucky = await db.get("SELECT lucky_eligible FROM attempts WHERE player_id = ? AND stage = 'warmup'", [firstId]);
  assert(warmupResult.json.done === true && warmupResult.json.result.score === 6 && warmupResult.json.result.rankTitle === "VIP WARM-UP" && Number(lucky.lucky_eligible) === 1, "warm-up scores 6 and is recorded for the lucky draw");
  const warmReplay = await request("POST", "/api/attempt/start", { cookie, body: { stage: "warmup" } });
  assert(warmReplay.status === 409, "a completed warm-up cannot be replayed");
  await db.run("UPDATE event_controls SET is_open = 1 WHERE stage_key = 'main'");
  const started = await request("POST", "/api/attempt/start", { cookie, body: { stage: "main" } });
  assert(started.status === 200 && started.json.questions.length === 10, "start serves 10 questions");
  assert(started.json.questions.filter((q) => q.phase === "easy").length === 2, "round has 2 easy MC questions");
  assert(started.json.questions.filter((q) => q.phase === "hard").length === 3, "round has 3 hard MC questions");
  assert(started.json.questions.filter((q) => q.type === "song").length === 5, "round has 5 song questions");
  const songs = started.json.questions.filter((q) => q.type === "song");
  assert(songs.slice(0, 3).every((q) => q.playSeconds === 3 && q.maxPlays === 3), "easy songs are 3 seconds with 3 plays");
  assert(songs.slice(3).every((q) => q.playSeconds === 2 && q.maxPlays === 2), "hard songs are 2 seconds with 2 plays");
  const startRaw = JSON.stringify(started.json);
  assert(!startRaw.includes('"correct"') && !startRaw.includes("aliases") && !startRaw.includes("songId") && !startRaw.includes('"section"'), "start payload omits the answer key and internal song labels");
  await db.run("UPDATE event_controls SET is_open = 0 WHERE stage_key = 'main'");
  const closedResume = await request("POST", "/api/attempt/start", { cookie, body: { stage: "main" } });
  assert(closedResume.status === 200 && closedResume.json.startedAt === started.json.startedAt, "closing the main challenge keeps a started attempt");
  await db.run("UPDATE event_controls SET is_open = 1 WHERE stage_key = 'main'");
  const again = await request("POST", "/api/attempt/start", { cookie, body: { stage: "main" } });
  const signature = (questions) => questions.map((question) => question.id || question.file).join("|");
  assert(again.status === 200 && again.json.startedAt === started.json.startedAt && signature(again.json.questions) === signature(started.json.questions), "refresh keeps the original timer and the same 10 questions");
  const savedSelection = await db.get("SELECT selection_json FROM attempts WHERE player_id = ? AND stage = 'main'", [firstId]);
  const selection = JSON.parse(savedSelection.selection_json);
  assert(selection.mcIds.length === 5 && selection.songIds.length === 5, "the attempt stores the selected question and song ids");

  await new Promise((resolve) => setTimeout(resolve, 1100));
  const zeroRound = JSON.parse((await db.get("SELECT round_json FROM attempts WHERE player_id = ? AND stage = 'main'", [firstId])).round_json);
  let zeroResult = null;
  for (let index = 0; index < 10; index++) {
    const question = zeroRound[index];
    const body = question.type === "mc"
      ? { stage: "main", index, choice: (question.correct + 1) % question.options.length }
      : { stage: "main", index, text: "definitely-wrong" };
    zeroResult = await request("POST", "/api/attempt/answer", { cookie, body });
    if (index === 0) {
      const mid = await request("GET", "/api/session", { cookie });
      assert(mid.json.main.startedAt === started.json.startedAt && mid.json.main.index === 1, "question 2 keeps the original timer");
    }
  }
  assert(zeroResult.json.done === true && zeroResult.json.result.score === 0 && zeroResult.json.result.rankTitle === "NEW FAN", "score 0 is NEW FAN");
  assert(zeroResult.json.result.breakdown.easy + zeroResult.json.result.breakdown.hard + zeroResult.json.result.breakdown.song === 0, "a zero score has an empty section breakdown");
  assert(zeroResult.json.result.elapsedSeconds >= 1 && zeroResult.json.result.elapsedSeconds < 30, "elapsed time comes from the server clock, not the client");
  assert(/^\d{2}:\d{2}$/.test(zeroResult.json.result.elapsedDisplay), "elapsed time is formatted");
  const duplicate = await request("POST", "/api/attempt/answer", { cookie, body: { stage: "main", index: 10, choice: 0 } });
  assert(duplicate.status === 409, "a second completion is rejected");
  const restart = await request("POST", "/api/attempt/start", { cookie, body: { stage: "main" } });
  assert(restart.status === 409, "completed player cannot start again");
  assert(zeroResult.json.result.whatsappUrl.includes("https://wa.me/60129088599?text=") && decodeURIComponent(zeroResult.json.result.whatsappUrl.split("text=")[1]).includes("SameNick") && decodeURIComponent(zeroResult.json.result.whatsappUrl.split("text=")[1]).includes("Score: 0/10"), "the voucher WhatsApp link is prefilled");

  const perfect = await register("0191000010", "Perfect");
  const perfectResult = await play(cookieFrom(perfect), 10);
  const perfectSum = perfectResult.json.result.breakdown.easy + perfectResult.json.result.breakdown.hard + perfectResult.json.result.breakdown.song;
  assert(perfectResult.json.result.score === 10 && perfectSum === 10 && perfectResult.json.result.breakdown.easy === 2 && perfectResult.json.result.breakdown.hard === 3 && perfectResult.json.result.breakdown.song === 5, "a perfect game is 10/10 with 2, 3 and 5 section points");
  assert(perfectResult.json.result.rankTitle === "TRUE VIP", "a perfect score is TRUE VIP");

  const board = await request("GET", "/api/leaderboard");
  const raw = JSON.stringify(board.json);
  const publicKeys = Object.keys(board.json.entries[0]).sort().join(",");
  assert(publicKeys === "completionTime,nickname,place,ranking,score,total", "leaderboard entries expose nickname, score, ranking and time only");
  assert(!raw.includes("60123456789") && !raw.includes("VIP-") && !raw.includes("SameNick") === false, "leaderboard JSON contains no phone number or player id");
  assert(!board.json.entries.some((entry) => entry.ranking === "VIP WARM-UP"), "warm-up results stay off the main rankings");
  assert(board.json.entries.some((entry) => entry.nickname === "SameNick"), "leaderboard shows nicknames");

  const john = await register("0181110001", "John");
  const amy = await register("0181110002", "Amy");
  const ken = await register("0181110003", "Ken");
  await play(cookieFrom(john), 1);
  await play(cookieFrom(amy), 1);
  await play(cookieFrom(ken), 1);
  const tieEarly = await register("0181110004", "TieEarly");
  const tieLate = await register("0181110005", "TieLate");
  await play(cookieFrom(tieEarly), 1);
  await play(cookieFrom(tieLate), 1);
  const johnId = await playerId("0181110001");
  const amyId = await playerId("0181110002");
  const kenId = await playerId("0181110003");
  const earlyId = await playerId("0181110004");
  const lateId = await playerId("0181110005");
  await db.run("UPDATE attempts SET score = 10, rank_title = 'TRUE VIP', rank_id = 'true', elapsed_seconds = 332, elapsed_display = '05:32', completed_at = '2026-12-16T10:00:00.000Z' WHERE player_id = ? AND stage = 'main'", [johnId]);
  await db.run("UPDATE attempts SET score = 10, rank_title = 'TRUE VIP', rank_id = 'true', elapsed_seconds = 375, elapsed_display = '06:15', completed_at = '2026-12-16T09:00:00.000Z' WHERE player_id = ? AND stage = 'main'", [amyId]);
  await db.run("UPDATE attempts SET score = 9, rank_title = 'TRUE VIP', rank_id = 'true', elapsed_seconds = 290, elapsed_display = '04:50', completed_at = '2026-12-16T08:00:00.000Z' WHERE player_id = ? AND stage = 'main'", [kenId]);
  await db.run("UPDATE attempts SET score = 8, rank_title = 'SENIOR VIP', rank_id = 'senior', elapsed_seconds = 100, elapsed_display = '01:40', completed_at = '2026-12-16T07:00:00.000Z' WHERE player_id = ? AND stage = 'main'", [earlyId]);
  await db.run("UPDATE attempts SET score = 8, rank_title = 'SENIOR VIP', rank_id = 'senior', elapsed_seconds = 100, elapsed_display = '01:40', completed_at = '2026-12-16T07:05:00.000Z' WHERE player_id = ? AND stage = 'main'", [lateId]);
  const ordered = await request("GET", "/api/leaderboard");
  const names = ordered.json.entries.map((entry) => entry.nickname);
  const johnAt = names.indexOf("John");
  const amyAt = names.indexOf("Amy");
  const kenAt = names.indexOf("Ken");
  const earlyAt = names.indexOf("TieEarly");
  const lateAt = names.indexOf("TieLate");
  assert(johnAt < amyAt && amyAt < kenAt, "higher score ranks first and faster time wins equal scores");
  assert(earlyAt < lateAt, "earliest completion wins an exact score-and-time tie");

  const denied = await request("GET", "/api/admin/overview");
  assert(denied.status === 401, "admin overview rejects anonymous users");
  const badLogin = await request("POST", "/api/admin/login", { body: { password: "nope" } });
  assert(badLogin.status === 401, "wrong admin password is rejected");
  const login = await request("POST", "/api/admin/login", { body: { password: "booth-admin-test" } });
  assert(login.status === 200, "correct admin password signs in");
  const adminCookie = cookieFrom(login);
  const found = await request("GET", "/api/admin/players?q=" + encodeURIComponent("John"), { cookie: adminCookie });
  assert(found.status === 200 && found.json.players.some((player) => player.nickname === "John" && player.phone_display), "admin search finds a nickname");
  const byPhone = await request("GET", "/api/admin/players?q=0181110003", { cookie: adminCookie });
  assert(byPhone.json.players.length === 1 && byPhone.json.players[0].nickname === "Ken", "admin search finds a phone number");
  const byNick = await request("GET", "/api/admin/players?q=" + encodeURIComponent("TieEarly"), { cookie: adminCookie });
  assert(byNick.json.players.length === 1 && byNick.json.players[0].nickname === "TieEarly", "admin search finds a nickname");
  const byScore = await request("GET", "/api/admin/players?status=completed&sort=score", { cookie: adminCookie });
  const scores = byScore.json.players.map((player) => player.score);
  assert(scores.length >= 3 && scores.every((score, index) => index === 0 || scores[index - 1] >= score), "admin score sort puts the highest score first");
  const byRank = await request("GET", "/api/admin/players?rank=" + encodeURIComponent("TRUE VIP") + "&status=completed&sort=score", { cookie: adminCookie });
  assert(byRank.json.players.length >= 3 && byRank.json.players.every((player) => player.rank_title === "TRUE VIP" && player.status === "completed"), "admin rank and status filters work");
  const overview = await request("GET", "/api/admin/overview", { cookie: adminCookie });
  assert(overview.json.totalRegistrations >= 8 && overview.json.completedQuizzes >= 7 && overview.json.fastestCompletion, "admin overview reports registrations, completions and fastest time");
  const exported = await request("GET", "/api/admin/export.csv", { cookie: adminCookie });
  assert(exported.status === 200 && exported.text.includes("John") && exported.text.includes("Phone Number") && !exported.text.includes("Full Name"), "admin CSV includes the phone and leaves out a full-name column");
  const noExport = await request("GET", "/api/admin/export.csv");
  assert(noExport.status === 401, "anonymous CSV export is rejected");
  const perfectId = await playerId("0191000010");
  const claimed = await request("POST", "/api/admin/players/" + encodeURIComponent(perfectId) + "/voucher", { cookie: adminCookie, body: { claimed: true } });
  const claimedAgain = await request("POST", "/api/admin/players/" + encodeURIComponent(perfectId) + "/voucher", { cookie: adminCookie, body: { claimed: true } });
  assert(claimed.status === 200 && claimedAgain.status === 409, "a voucher can be recorded once");
  const rankings = await request("GET", "/api/admin/rankings", { cookie: adminCookie });
  const rankNames = rankings.json.rankings.map((row) => row.nickname);
  assert(rankings.status === 200 && rankNames.indexOf("John") < rankNames.indexOf("Amy") && rankNames.indexOf("Amy") < rankNames.indexOf("Ken") && rankNames.indexOf("TieEarly") < rankNames.indexOf("TieLate"), "admin top 10 uses score, then time, then completion timestamp");
  assert(rankings.json.rankings.length <= 10 && rankings.json.rankings.every((row) => row.phone && row.completedAt && row.completionTime && row.total === 10), "admin top 10 comes from completed main attempts and includes the phone");
  const hiddenRank = await request("GET", "/api/admin/rankings");
  const publicAfter = await request("GET", "/api/leaderboard");
  assert(hiddenRank.status === 401 && publicAfter.json.entries.map((entry) => entry.nickname).join(",") === rankNames.join(",") && !JSON.stringify(publicAfter.json).includes(rankings.json.rankings[0].phone), "top 10 is admin-only and the public leaderboard still hides phone numbers");
  const directory = await request("GET", "/api/admin/directory?q=" + encodeURIComponent("SameNick"), { cookie: adminCookie });
  assert(directory.json.players.some((player) => player.nickname === "SameNick" && player.warmupStatus === "completed" && player.mainStatus === "completed" && player.score === 0 && player.voucher_status === "not_claimed"), "player management shows warm-up, main result and voucher status");
  const directoryPhone = await request("GET", "/api/admin/directory?q=0181110003", { cookie: adminCookie });
  assert(directoryPhone.json.players.length === 1 && directoryPhone.json.players[0].nickname === "Ken" && directoryPhone.json.players[0].phone_display, "player management search finds a phone number");
  const marketingRow = await request("GET", "/api/admin/directory?q=" + encodeURIComponent("OptedIn"), { cookie: adminCookie });
  const declinedAdmin = await request("GET", "/api/admin/directory?q=" + encodeURIComponent("NoMarketing"), { cookie: adminCookie });
  const legacyAdmin = await request("GET", "/api/admin/directory?q=" + encodeURIComponent("LegacyFan"), { cookie: adminCookie });
  assert(marketingRow.json.players.length === 1 && marketingRow.json.players[0].marketingConsent === true, "admin shows a marketing opt-in");
  assert(declinedAdmin.json.players.length === 1 && declinedAdmin.json.players[0].marketingConsent === false, "admin shows a declined marketing choice");
  assert(legacyAdmin.json.players.length === 1 && legacyAdmin.json.players[0].marketingConsent === false, "admin can still open an existing player who has not opted in");
  const pending = await request("GET", "/api/admin/vouchers?status=pending", { cookie: adminCookie });
  const claimedList = await request("GET", "/api/admin/vouchers?status=claimed", { cookie: adminCookie });
  assert(claimed.json.claimedAt && claimedList.json.vouchers.some((row) => row.nickname === "Perfect" && row.voucherStatus === "CLAIMED" && row.claimedAt) && !pending.json.vouchers.some((row) => row.nickname === "Perfect"), "claimed vouchers leave the pending list and keep a claim time");
  const stillClaimed = await request("GET", "/api/admin/vouchers?status=claimed", { cookie: adminCookie });
  assert(stillClaimed.json.vouchers.some((row) => row.nickname === "Perfect" && row.voucherStatus === "CLAIMED"), "voucher status stays claimed after another read");
  const voucherCsv = await request("GET", "/api/admin/vouchers.csv", { cookie: adminCookie });
  const voucherCsvDenied = await request("GET", "/api/admin/vouchers.csv");
  assert(voucherCsv.status === 200 && voucherCsv.text.includes("Perfect") && voucherCsv.text.includes("CLAIMED") && voucherCsv.text.includes("Phone Number") && voucherCsvDenied.status === 401, "voucher CSV is admin-only");
  const playerVoucher = await request("POST", "/api/admin/players/" + encodeURIComponent(johnId) + "/voucher", { cookie: cookieFrom(john), body: { claimed: true } });
  assert(playerVoucher.status === 401, "a player cannot mark a voucher claimed");
  const finalist = await request("POST", "/api/admin/players/" + encodeURIComponent(johnId) + "/finalist", { cookie: adminCookie, body: { finalistStatus: "confirmed", offlineResult: "Won the booth round", champion: true } });
  assert(finalist.status === 200, "admin can confirm a finalist and champion");
  const changed = await request("POST", "/api/admin/players/" + encodeURIComponent(kenId) + "/result", { cookie: adminCookie, body: { score: 10 } });
  assert(changed.status === 409, "a completed score cannot be changed");
  const opened = await request("POST", "/api/admin/event", { cookie: adminCookie, body: { main: true, warmup: true } });
  assert(opened.status === 200 && opened.json.main === true, "admin event controls persist");
  const later = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const scheduled = await request("POST", "/api/admin/event", { cookie: adminCookie, body: { mainOpensAt: later } });
  assert(scheduled.status === 200 && scheduled.json.main === false && scheduled.json.mainScheduled === true, "a future schedule keeps the main challenge closed");
  const scheduledPlayer = await register("0192000012", "LaterFan");
  const scheduledStart = await request("POST", "/api/attempt/start", { cookie: cookieFrom(scheduledPlayer), body: { stage: "main" } });
  assert(scheduledStart.status === 403, "a schedule does not open the main challenge by itself");
  const luckyDraw = await request("POST", "/api/admin/players/" + encodeURIComponent(firstId) + "/lucky", { cookie: adminCookie, body: { eligible: true, winner: true } });
  assert(luckyDraw.status === 200 && luckyDraw.json.winner === true, "admin can mark a warm-up lucky draw winner");
  await request("POST", "/api/admin/event", { cookie: adminCookie, body: { main: true } });
  const reset = await request("POST", "/api/admin/players/" + encodeURIComponent(firstId) + "/reset", { cookie: adminCookie, body: { stage: "main" } });
  assert(reset.status === 200, "admin can reset one stage");
  const audit = await request("GET", "/api/admin/audit", { cookie: adminCookie });
  const actions = audit.json.entries.map((entry) => entry.action);
  const voucherAudit = audit.json.entries.find((entry) => entry.action === "voucher_update");
  assert(actions.includes("voucher_update") && actions.includes("champion_selected") && actions.includes("registration_reset"), "audit log records voucher, champion and reset actions");
  assert(voucherAudit && voucherAudit.detail.adminSession && voucherAudit.detail.adminSession.length === 12 && voucherAudit.detail.claimedAt, "voucher audit records the admin session and claim time");
  assert(!JSON.stringify(audit.json).includes("60123456789"), "audit details do not store the full phone number");
  const afterReset = await request("POST", "/api/attempt/start", { cookie, body: { stage: "main" } });
  assert(afterReset.status === 200 && afterReset.json.status === "in_progress", "reset player can start one new main attempt");

  const bank = await request("GET", "/server/quiz-bank.js");
  const songsFile = await request("GET", "/audio/song_bank.json");
  const manifest = await request("GET", "/audio/manifest.json");
  assert(bank.status === 404 && songsFile.status === 404 && manifest.status === 404, "answer banks are not publicly downloadable");
  assert(!index.includes("/ 21") && !index.includes("0 / 21"), "the game page no longer shows a 21-point score");

  await new Promise((resolve) => server.close(resolve));
  await db.close();
  const restarted = await start(0);
  base = "http://127.0.0.1:" + restarted.address().port;
  const persisted = await request("GET", "/api/leaderboard");
  assert(persisted.json.entries.some((entry) => entry.nickname === "Amy"), "leaderboard survives a server restart");
  await new Promise((resolve) => restarted.close(resolve));
  await db.close();
  fs.rmSync(dbFile, { force: true });
  fs.rmSync(dbFile + "-wal", { force: true });
  fs.rmSync(dbFile + "-shm", { force: true });

  if (failures) {
    console.error(failures + " test(s) failed");
    process.exit(1);
  }
  console.log("All registration tests passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
