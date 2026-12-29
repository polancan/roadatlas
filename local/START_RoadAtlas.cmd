@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title RoadAtlas V21.1 - lokalni aplikace
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Chybi Node.js. Nainstalujte Node.js 24 LTS x64 z https://nodejs.org/
  echo Pote spustte tento soubor znovu.
  pause
  exit /b 1
)
where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo Chybi npm. Nainstalujte Node.js vcetne npm.
  pause
  exit /b 1
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)"
if errorlevel 1 (
  echo Je potreba Node.js 22.13 nebo novejsi, doporuceno Node.js 24 LTS x64.
  pause
  exit /b 1
)
if not exist "node_modules\miniflare\package.json" goto INSTALL
if not exist ".runtime-v17-ready" goto INSTALL
goto RUN

:INSTALL
echo Prvni spusteni: instaluji lokalni runtime. Je nutne pripojeni k internetu.
call npm.cmd ci --no-audit --no-fund
if errorlevel 1 (
  echo Instalace se nezdarila. Zkontrolujte pripojeni k registry.npmjs.org.
  pause
  exit /b 1
)
echo OK>.runtime-v17-ready

:RUN
echo Spoustim RoadAtlas. Data budou v adresari data.
node local-server.mjs --open %*
if errorlevel 1 (
  echo Spusteni se nezdarilo. Podrobnost je uvedena vyse.
  pause
  exit /b 1
)
endlocal
