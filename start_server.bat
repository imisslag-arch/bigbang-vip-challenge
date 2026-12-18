@echo off
setlocal
cd /d "%~dp0"
echo Starting BIGBANG VIP CHALLENGE on http://localhost:8780
echo Keep this window open. Press Ctrl+C to stop.
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install from https://nodejs.org then retry.
  pause
  exit /b 1
)
start "" http://localhost:8780
node server/index.js
endlocal
