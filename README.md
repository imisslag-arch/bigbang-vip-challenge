# BIGBANG VIP Challenge

YEW SPACE × BIGBANG offline-friendly VIP quiz (21 questions).

**Live (phone HTTPS):** https://bigbang-vip-challenge.onrender.com/  
**Mirror:** https://imisslag-arch.github.io/bigbang-vip-challenge/  
**Repo:** https://github.com/imisslag-arch/bigbang-vip-challenge  
**Sponsor:** [YEW'S SPACE Camera Rental](https://www.yewspace.my/) · Instagram [@yewspace_camerarental](https://www.instagram.com/yewspace_camerarental/)

## QR → jump into quiz

- **Scan URL (auto-start):** https://bigbang-vip-challenge.onrender.com/?play=1  
- **QR image:** `assets/quiz-qr.png`  
- **Print page:** open `qr.html` (or `/qr.html` on the live site) and print for booth use.

## Play

- Open the **Live** link on any phone browser (Safari / Chrome) — HTTPS works for audio + Instagram share.
- Or scan the QR / open `/?play=1` to skip the home screen and start answering immediately.
- 10 Easy MC + 5 Hell MC + 6 Guess The Song = **21** questions.
- Song clips: 5s / 3s / 2s (approved short excerpts only).

## Official ranks

| Score | Rank |
|------:|------|
| 0–6 | NEW FAN |
| 7–13 | REAL FAN |
| 14–19 | SENIOR VIP |
| 20–21 | TRUE VIP |

Winner prize (campaign): free sponsored \*\*rent\*\* of a \*\*vivo X500 Pro Max\*\* during BIGBANG concerts (YEW'S SPACE).

## Local run

```bash
npx --yes serve -l 8000 .
```

Or double-click `start_server.bat` on Windows.

## Deploy (Render)

Already live: **https://bigbang-vip-challenge.onrender.com/**  
Service auto-deploys on every push to `master` (`render.yaml` Blueprint / static site).

## Structure

```
index.html          Quiz app
assets/             Logo + concert background
audio/5s|3s|2s/     Approved guess-the-song clips
tools/              Batch / test helpers
```
