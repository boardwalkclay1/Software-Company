@echo off
title Automation Center
cd /d "%~dp0"

where py >nul 2>&1
if %errorlevel%==0 (
    py -3 "py\backend-manager\server.py"
) else (
    python "py\backend-manager\server.py"
)

if errorlevel 1 (
    echo.
    echo Failed to start Automation Center.
    pause
)
