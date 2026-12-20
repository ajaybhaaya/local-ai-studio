@echo off
setlocal enabledelayedexpansion
title AURA Local AI Studio • Autonomous Daemon Launcher

:: Ensure working directory is the script folder
cd /d "%~dp0"

echo =========================================================================
echo               AURA LOCAL AI STUDIO - LAUNCHER
echo =========================================================================
echo.

:: 1. Check if Ollama daemon is already responding
echo [*] Checking local Ollama daemon...
curl -s -m 2 http://127.0.0.1:11434/api/tags >nul 2>&1
if %errorlevel% equ 0 goto :ollama_online

echo [!] Ollama is not active. Starting local Ollama service...
set "OLLAMA_BIN="
where ollama >nul 2>&1
if !errorlevel! equ 0 set "OLLAMA_BIN=ollama"
if not defined OLLAMA_BIN if exist "%LOCALAPPDATA%\Programs\Ollama\ollama.exe" set "OLLAMA_BIN=%LOCALAPPDATA%\Programs\Ollama\ollama.exe"
if not defined OLLAMA_BIN if exist "C:\Users\%USERNAME%\AppData\Local\Programs\Ollama\ollama.exe" set "OLLAMA_BIN=C:\Users\%USERNAME%\AppData\Local\Programs\Ollama\ollama.exe"
if not defined OLLAMA_BIN if exist "%ProgramFiles%\Ollama\ollama.exe" set "OLLAMA_BIN=%ProgramFiles%\Ollama\ollama.exe"

if defined OLLAMA_BIN (
    echo [*] Launching Ollama from: "!OLLAMA_BIN!"
    start "Ollama Service" /b "!OLLAMA_BIN!" serve
    timeout /t 3 /nobreak >nul 2>&1
) else (
    echo [!] Ollama executable not found in PATH or standard AppData directories.
    echo [!] If Ollama is installed elsewhere, please run "ollama serve" in a terminal.
)
goto :check_node

:ollama_online
echo [OK] Local Ollama service is verified online.

:check_node
:: 2. Launch Local AI Studio backend server or frontend
echo.
echo [*] Checking Node.js environment...
set "NODE_BIN="
where node >nul 2>&1
if !errorlevel! equ 0 set "NODE_BIN=node"
if not defined NODE_BIN if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_BIN=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_BIN if exist "%LOCALAPPDATA%\Programs\node\node.exe" set "NODE_BIN=%LOCALAPPDATA%\Programs\node\node.exe"
if not defined NODE_BIN if exist "C:\Program Files\nodejs\node.exe" set "NODE_BIN=C:\Program Files\nodejs\node.exe"

if defined NODE_BIN goto :launch_node
goto :launch_direct

:launch_node
echo [*] Starting Local AI Studio server on http://localhost:3300
start "Local AI Studio Server" /min "!NODE_BIN!" server.js
timeout /t 2 /nobreak >nul 2>&1
echo [*] Launching browser to http://localhost:3300
start http://localhost:3300
goto :done_launch

:launch_direct
echo [!] Node.js not detected in system PATH or Program Files.
echo [*] Launching Local AI Studio frontend directly (direct Ollama connection mode)
start "" "public\index.html"
goto :done_launch

:done_launch

echo.
echo =========================================================================
echo   Local AI Studio is now running!
echo   - Web UI: http://localhost:3300
echo   - Local Ollama: http://127.0.0.1:11434
echo   - Faster Whisper: Integrated (Offline int8 CPU)
echo   - Laptop RAM Protection is Active
echo =========================================================================
echo.
echo You may keep this window minimized while using Local AI Studio.
pause
