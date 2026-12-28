@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nebyl nalezen. Nainstalujte Node.js a spustte START_RoadAtlas.cmd.
  pause
  exit /b 1
)
if not exist "node_modules\miniflare\package.json" (
  echo Nejdrive spustte START_RoadAtlas.cmd pro instalaci runtime zavislosti.
  pause
  exit /b 1
)
echo Test probiha v docasnem adresari; Vase data se nemeni.
node verify-local.mjs
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" goto DONE
node lan-test.mjs
set "RESULT=%ERRORLEVEL%"
:DONE
if "%RESULT%"=="0" (echo Vsechny automaticke integracni testy prosly.) else (echo Test selhal. Zkopirujte prosim vystup.)
pause
exit /b %RESULT%
