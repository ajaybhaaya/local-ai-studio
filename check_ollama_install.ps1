$ollamaPaths = @(
    "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe",
    "C:\Users\ajays\AppData\Local\Programs\Ollama\ollama.exe",
    "C:\Program Files\Ollama\ollama.exe"
)

foreach ($p in $ollamaPaths) {
    if (Test-Path $p) {
        Write-Output "FOUND_OLLAMA: $p"
    } else {
        Write-Output "NOT_FOUND: $p"
    }
}

$whereOllama = Get-Command ollama -ErrorAction SilentlyContinue
if ($whereOllama) {
    Write-Output "COMMAND_FOUND: $($whereOllama.Source)"
} else {
    Write-Output "COMMAND_NOT_FOUND: ollama is not in PATH"
}
