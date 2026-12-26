@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
echo Ukoncete RoadAtlas (Ctrl+C). Zadejte cestu ke slozce se souborem manifest.json.
set /p "SNAPSHOT=Cesta k zaloze: "
if not defined SNAPSHOT exit /b 1
echo Obnova nahradi slozku data. Predchozi data zustanou v data.before-restore-*.
set /p "CONFIRM=Pro potvrzeni napiste OBNOVIT: "
if /i not "%CONFIRM%"=="OBNOVIT" exit /b 1
set "ROADATLAS_CONFIRM_RESTORE=yes"
node local-snapshot.mjs restore "%SNAPSHOT%"
if errorlevel 1 echo Obnova nebyla dokoncena.
pause
