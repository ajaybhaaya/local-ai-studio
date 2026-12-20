Write-Output "=== SYSTEM DIAGNOSTIC ==="

Write-Output "`n[1] Checking running processes (ollama, node):"
Get-Process -Name "ollama*", "node*" -ErrorAction SilentlyContinue | Select-Object Id, ProcessName, Path

Write-Output "`n[2] Checking Port 11434 (Ollama):"
try {
    $tcp11434 = Test-NetConnection -ComputerName 127.0.0.1 -Port 11434 -WarningAction SilentlyContinue
    Write-Output "Port 11434 Open: $($tcp11434.TcpTestSucceeded)"
} catch {
    Write-Output "Port 11434 Test Failed: $_"
}

Write-Output "`n[3] Checking Ollama API response (http://127.0.0.1:11434/api/tags):"
try {
    $resp = Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -Method Get -TimeoutSec 3 -ErrorAction Stop
    Write-Output "Ollama is responding! Installed models:"
    if ($resp.models) {
        $resp.models | ForEach-Object { Write-Output " - $($_.name) ($($_.size) bytes)" }
    } else {
        Write-Output "No models found in Ollama (list is empty)."
    }
} catch {
    Write-Output "Could not reach Ollama API: $($_.Exception.Message)"
}

Write-Output "`n[4] Checking Port 3300 (Local AI Studio Backend):"
try {
    $tcp3300 = Test-NetConnection -ComputerName 127.0.0.1 -Port 3300 -WarningAction SilentlyContinue
    Write-Output "Port 3300 Open: $($tcp3300.TcpTestSucceeded)"
} catch {
    Write-Output "Port 3300 Test Failed: $_"
}
