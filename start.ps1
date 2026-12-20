# AURA Local AI Studio - PowerShell Launcher
Write-Host "=================================================" -ForegroundColor Cyan
Write-Host "     AURA LOCAL AI STUDIO - LAUNCHER" -ForegroundColor Yellow
Write-Host "=================================================" -ForegroundColor Cyan

# 1. Check Ollama
$ollamaUp = $false
try {
    $res = Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 2 -ErrorAction Stop
    $ollamaUp = $true
} catch {
    $ollamaUp = $false
}

if (-not $ollamaUp) {
    Write-Host "[*] Starting Ollama daemon..." -ForegroundColor Yellow
    $ollamaCmd = Get-Command "ollama" -ErrorAction SilentlyContinue
    if ($ollamaCmd) {
        Start-Process -FilePath "ollama" -ArgumentList "serve" -WindowStyle Hidden
    } else {
        $localPath = "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe"
        if (Test-Path $localPath) {
            Start-Process -FilePath $localPath -ArgumentList "serve" -WindowStyle Hidden
        } else {
            Write-Host "[!] Could not find ollama.exe automatically. Please ensure 'ollama serve' is running." -ForegroundColor Red
        }
    }
    Start-Sleep -Seconds 2
} else {
    Write-Host "[OK] Ollama is online." -ForegroundColor Green
}

# 2. Check Node & start server
$nodeCmd = Get-Command "node" -ErrorAction SilentlyContinue
if ($nodeCmd) {
    Write-Host "[*] Starting server on http://localhost:3300..." -ForegroundColor Cyan
    Start-Process -FilePath "node" -ArgumentList "server.js" -WindowStyle Minimized
    Start-Sleep -Seconds 2
    Start-Process "http://localhost:3300"
} else {
    Write-Host "[!] Node.js not detected in PATH. Opening index.html directly with direct Ollama connection..." -ForegroundColor Yellow
    Start-Process "public\index.html"
}
