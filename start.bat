@echo off
title Folio
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and run this file again.
  pause
  exit /b 1
)

rem Install when package-lock.json differs from the one last installed.
fc /b package-lock.json node_modules\.folio-installed >nul 2>nul
if errorlevel 1 (
  echo Installing packages. This happens only when they change...
  call npm install
  if errorlevel 1 (
    echo.
    echo The install failed. The error is shown above.
    pause
    exit /b 1
  )
  copy /y package-lock.json node_modules\.folio-installed >nul
)

echo Starting Folio. Your browser will open in a few seconds.
echo Keep this window open. Press Ctrl+C here to stop.
start "" /min cmd /c "timeout /t 6 /nobreak >nul & start http://localhost:3000"
call npm run dev
pause
