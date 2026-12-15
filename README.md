# BIGBANG VIP Challenge

YEW SPACE × BIGBANG offline-friendly VIP quiz (21 questions).

**Live:** deploy via Render after connecting this repo.  
**Sponsor:** [YEW'S SPACE Camera Rental](https://www.yewspace.my/) · Instagram [@yewspace_camerarental](https://www.instagram.com/yewspace_camerarental/)

## Play

- Open the site on phone or desktop (same Wi‑Fi not required once hosted).
- 10 Easy MC + 5 Hell MC + 6 Guess The Song = **21** questions.
- Song clips: 5s / 3s / 2s (approved short excerpts only).

## Official ranks

| Score | Rank |
|------:|------|
| 0–6 | NEW FAN |
| 7–13 | REAL FAN |
| 14–19 | SENIOR VIP |
| 20–21 | TRUE VIP |

Winner prize (campaign): free sponsored **vivo X500 Pro Max** during BIGBANG concerts (YEW'S SPACE).

## Local run

```bash
npx --yes serve -l 8000 .
```

Or double-click `start_server.bat` on Windows.

## Deploy (Render)

1. Push this repo to GitHub (public).
2. In [Render](https://dashboard.render.com/) → **New** → **Static Site**.
3. Connect the repo; publish directory = `.` (root).
4. Or use Blueprint: `render.yaml` in repo root.

Phone tip: open the Render URL over **HTTPS** so audio + Instagram share work on mobile Safari/Chrome.

## Structure

```
index.html          Quiz app
assets/             Logo + concert background
audio/5s|3s|2s/     Approved guess-the-song clips
tools/              Batch / test helpers
```
