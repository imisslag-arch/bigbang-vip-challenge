# BIGBANG VIP Challenge

YEW SPACE × BIGBANG VIP quiz. Each game is 10 questions.

**Live (phone HTTPS):** https://bigbang-vip-challenge.onrender.com/  
**Mirror:** https://imisslag-arch.github.io/bigbang-vip-challenge/  
**Repo:** https://github.com/imisslag-arch/bigbang-vip-challenge  
**Sponsor:** [YEW'S SPACE Camera Rental](https://www.yewspace.my/) · Instagram [@yewspace_camerarental](https://www.instagram.com/yewspace_camerarental/)

## QR → registration

- **Scan URL:** https://bigbang-vip-challenge.onrender.com/?play=1  
- **QR image:** `assets/quiz-qr.png`  
- **Print page:** open `qr.html` (or `/qr.html` on the live site) and print for booth use.
- `?play=1` opens registration. The quiz starts only after the player taps START CHALLENGE.

## Play

- Open the site on a phone browser (Safari / Chrome). HTTPS is required for audio and Instagram share.
- Join with a nickname and Malaysian mobile number. Nicknames may repeat. One phone number can register once.
- Each player can finish VIP WARM-UP once and THE MAIN CHALLENGE once. The warm-up is five fixed easy questions plus one fixed easy song. The main challenge stays closed until an admin opens it.
- The public VIP RANKINGS show nickname, score out of 10, fan ranking and completion time for the main challenge only.
- 2 Easy MC + 3 Hard MC + 3 Easy songs + 2 Hard songs = **10** questions.
- Easy songs play a 3-second clip up to 3 times. Hard songs play a 2-second clip up to 2 times.
- One count-up timer runs for the whole quiz. It starts when question 01 appears and stops when question 10 is submitted. There is no time limit.
- Song clips: 5s / 3s / 2s (approved short excerpts only). Clip length and replay limits are unchanged.

## Official ranks

The tier names are unchanged: NEW FAN, REAL FAN, SENIOR VIP, TRUE VIP.

Main Challenge scores use these lines: NEW FAN 0–3, REAL FAN 4–6, SENIOR VIP 7–8, TRUE VIP 9–10. The warm-up is scored out of 6 and does not use these tiers.

Winner prize (campaign): free sponsored \*\*rent\*\* of a \*\*vivo X500 Pro Max\*\* during BIGBANG concerts (YEW'S SPACE).

## Local run

Registration, scoring and the leaderboard need the Node server. A static file server cannot save results.

```bash
node server/index.js
```

Open http://localhost:8780. On Windows you can double-click `start_server.bat`.

Without `DATABASE_URL`, results are stored in local SQLite (`data/vip.sqlite` or `DB_FILE`). That file is for development only. Copy `.env.example` and set `ADMIN_PASSWORD` before using `admin.html`.

```bash
node tools/test_registration.js
```

## Deploy (Render)

The current production URL is still the accepted static site: **https://bigbang-vip-challenge.onrender.com/**

This branch does not replace that site. The Node app is a separate Render service, `bigbang-vip-app`. The static site stays up and, after a later approved cutover, publishes `static-forward/` so existing QR codes keep working. Do not merge this branch to `master` until the Node service has been tested. Render auto-deploys `master`. GitHub Pages cannot run the API.

Set these on the Node service before its first boot. Do not put the values in Git:

- `DATABASE_URL` — Supabase Postgres session-pooler connection string. Do not use the YEW SPACE POS database.
- `ADMIN_PASSWORD` — a new dashboard password, at least 8 characters
- `SESSION_SECRET` — a new long random string

## Structure

```
index.html          Quiz, registration and result card
leaderboard.html    Public leaderboard
admin.html          Protected admin dashboard
server/             API, scoring, phone rules and database
static-forward/     Forwarding page for the existing static site
assets/             Logo + concert background
audio/5s|3s|2s/     Approved guess-the-song clips
tools/              Tests and maintenance helpers
```
