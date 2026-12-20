@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
set OUT=pour_claude.txt
if exist %OUT% del %OUT%

call :ajoute world_base.html
call :ajoute places\dreamcore-world.js
call :ajoute engine\guardian-cat.js
call :ajoute audio-manager.js
call :ajoute settings.html

echo ================================================== >> %OUT%
echo EXTRAIT : places\dreamcore.js (seulement les lignes utiles) >> %OUT%
echo ================================================== >> %OUT%
findstr /n /i /c:"localStorage" /c:"import " /c:"export " /c:"guardian" /c:"seenPlaces" /c:"IllusionAudio" /c:"BTLoad" places\dreamcore.js >> %OUT%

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
