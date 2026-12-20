@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0deplacer-home.ps1"
echo.
echo Termine. Le rapport est dans rapport-home.txt
pause
