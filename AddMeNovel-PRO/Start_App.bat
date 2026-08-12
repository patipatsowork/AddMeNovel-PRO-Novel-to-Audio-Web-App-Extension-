@echo off
:: If not minimized yet, restart this script minimized
if not DEFINED IS_MINIMIZED set IS_MINIMIZED=1 && start "" /min "%~dpnx0" %* && exit

cd /d "%~dp0"
title Novel2Audio Backend Server
echo =======================================================
echo          Novel2Audio Server is RUNNING!
echo =======================================================
echo.
echo This window is automatically minimized to your taskbar.
echo Please DO NOT close it while using the app.
echo.
python server.py
