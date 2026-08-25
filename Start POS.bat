@echo off
title Hikkaduwa Optical POS
cd /d "%~dp0"

echo Starting Hikkaduwa Optical POS System...
echo.

:: Start server in a new window
start "POS Server" cmd /k "cd /d "%~dp0server" && npm run dev"

:: Wait for server to be ready
timeout /t 3 /nobreak >nul

:: Open browser to the app
start http://localhost:5173

:: Keep this window open
echo.
echo  ========================================
echo   Hikkaduwa Optical POS is running!
echo   Close this window or press Ctrl+C to stop.
echo  ========================================
echo.
pause
