@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
set OUT=pour_claude.txt
if exist %OUT% del %OUT%

call :ajoute world_base.html
call :ajoute loader.js
call :ajoute avatar-loader.js
call :ajoute places\home.js
call :ajoute places\guardian-cat.js
call :ajoute engine\guardian-cat.js

echo.
echo Fichier cree : %CD%\%OUT%
for %%A in (%OUT%) do echo Taille : %%~zA octets
pause
exit /b

:ajoute
echo ================================================== >> %OUT%
echo FICHIER : %~1 >> %OUT%
echo ================================================== >> %OUT%
if exist "%~1" (type "%~1" >> %OUT%) else (echo [INTROUVABLE] >> %OUT%)
echo. >> %OUT%
echo. >> %OUT%
exit /b