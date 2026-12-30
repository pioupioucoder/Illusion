@echo off
rem A mettre dans le dossier du site (a cote de world_base.html), puis double-cliquer.
cd /d "%~dp0"
set P=world-escape-game\places
set C=world-escape-game\objects\escape-computer.js

if not exist "%P%\escape-game-day1.js" goto manque
findstr /c:"escape-game-day1.js" "%P%\escape-game-world.js" >nul || goto manque

powershell -NoProfile -Command "$f=(Resolve-Path '%C%').Path; $t=[IO.File]::ReadAllText($f); [IO.File]::WriteAllText($f, $t.Replace('../places/escape-intro.js','../places/escape-game-day1.js'))"
findstr /c:"escape-game-day1.js" "%C%" >nul || goto rate

del "%P%\escape-game.js" "%P%\escape-intro.js" "%P%\theatre.js" 2>nul
echo Termine : les anciens fichiers sont supprimes.
pause
exit /b 0

:manque
echo Copie d'abord les fichiers du zip dans ce dossier. Rien n'a ete supprime.
pause
exit /b 1

:rate
echo escape-computer.js n'a pas pu etre corrige. Rien n'a ete supprime.
pause
exit /b 1
