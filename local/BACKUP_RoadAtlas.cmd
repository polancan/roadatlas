@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
echo Ukoncete nejdrive RoadAtlas (Ctrl+C). Zalohu provedu jen pri volnych datech.
node local-snapshot.mjs backup
if errorlevel 1 echo Zaloha nebyla dokoncena.
pause
