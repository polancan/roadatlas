@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
echo RoadAtlas - docasny HTTP pristup z duveryhodne domaci site
echo Heslo, relace a fotografie nejsou pres HTTP sifrovane.
echo Nepouzivejte na verejne Wi-Fi, hostovske siti ani pres Internet.
echo Spravce musi byt jiz nastaven pomoci START_RoadAtlas.cmd.
choice /C AN /N /M "Povolit docasny HTTP pristup v mistni siti? [A/N] "
if errorlevel 2 exit /b 0
call START_RoadAtlas.cmd --lan --allow-http-lan %*
exit /b %ERRORLEVEL%
