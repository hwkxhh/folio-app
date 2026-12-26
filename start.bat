@echo off
title Folio
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and run this file again.
  pause
  exit /b 1
)

rem npm writes this file only when an install has finished.
if not exist "node_modules\.package-lock.json" (
  echo Installing packages. This happens only the first time...
  call npm install
  if errorlevel 1 (
    echo.
    echo The install failed. The error is shown above.
    pause
    exit /b 1
  )
)

echo Starting Folio. Your browser will open in a few seconds.
echo Keep this window open. Press Ctrl+C here to stop.
start "" /min cmd /c "timeout /t 6 /nobreak >nul & start http://localhost:3000"
call npm run dev
pause
