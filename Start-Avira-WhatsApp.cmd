@echo off
setlocal
title Avira WhatsApp - Connect account
chcp 65001 >nul

pushd "%~dp0deploy\whatsapp" 2>nul
if errorlevel 1 goto missing_archive
if not exist "bridge.mjs" goto missing_archive

where node.exe >nul 2>&1
if errorlevel 1 if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
node.exe -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 goto missing_node
where npm.cmd >nul 2>&1
if errorlevel 1 goto missing_node

set "AVIRA_WHATSAPP_NUMBER=972552988733"
set "AVIRA_WA_STATE=%LOCALAPPDATA%\Avira\WhatsApp-Support"
set "AVIRA_WA_PAIR_ONLY=1"
set "AVIRA_WA_PAIR="
set "AVIRA_WA_PHONE_PAIR="
if defined PUPPETEER_EXECUTABLE_PATH goto install
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "PUPPETEER_EXECUTABLE_PATH=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined PUPPETEER_EXECUTABLE_PATH if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" set "PUPPETEER_EXECUTABLE_PATH=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"

:install
if defined PUPPETEER_EXECUTABLE_PATH set "PUPPETEER_SKIP_DOWNLOAD=true"
if exist "node_modules\whatsapp-web.js\package.json" if exist "node_modules\qrcode-terminal\package.json" goto pair
echo Installing the Avira WhatsApp dependencies. Leave this window open.
call npm.cmd ci --no-audit --no-fund
if errorlevel 1 goto failed

:pair
echo On the Avira phone: WhatsApp ^> Linked devices ^> Link a device.
echo Scan the QR in the separate WhatsApp window. This mode does not forward messages.
node.exe bridge.mjs
if errorlevel 1 goto failed
popd
pause
exit /b 0

:missing_archive
echo Extract the entire Avira archive, then run this file from the extracted folder.
pause
exit /b 1

:missing_node
echo Install Node.js 24 LTS or later, then open this file again.
echo https://nodejs.org/en/download
goto failed

:failed
echo Avira pairing did not start or finish. Keep this window open to check the message.
popd
pause
exit /b 1
