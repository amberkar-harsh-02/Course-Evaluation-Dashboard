# Runs the Course Eval app on this computer so the admin can use the lab Mac Studio model (free, admin only).
# Ollama on the Mac Studio listens only on the Mac itself; this script reaches it through an SSH tunnel that needs
# this computer's key, so nobody else on the network can use the model.
# Usage:  powershell -ExecutionPolicy Bypass -File "<path to Main>\CourseEvalApp\start_local.ps1" [-MacHost <ip>] [-Model <tag>]
# Opens four windows (SSH tunnel, text extraction, app server, website) and then the website in the browser.
# Data stays on this computer (CourseEvalApp\backend\courseeval_dev.db); nothing is sent to the live site.
param(
    [string]$MacHost = '192.168.0.216',
    [string]$MacUser = 'seclab',
    [string]$SshKey = "$env:USERPROFILE\.ssh\macstudio",
    [string]$Model = '',          # empty = the default in NLP/settings.py
    [int]$TunnelPort = 11435      # local end of the tunnel; NLP/settings.py expects 11435
)
$ErrorActionPreference = 'Stop'
$Main = Split-Path -Parent $PSScriptRoot
$Py = Join-Path $Main '.venv\Scripts\python.exe'
$OllamaUrl = "http://127.0.0.1:${TunnelPort}/api/generate"

function Test-Port([string]$HostName, [int]$Port) {
    $client = New-Object System.Net.Sockets.TcpClient
    try { return $client.ConnectAsync($HostName, $Port).Wait(3000) -and $client.Connected } catch { return $false } finally { $client.Close() }
}

if (-not (Test-Path $Py)) { Write-Host "Python environment not found at $Py" -ForegroundColor Red; exit 1 }
if (-not (Test-Path $SshKey)) { Write-Host "SSH key not found at $SshKey" -ForegroundColor Red; exit 1 }

# 1. SSH tunnel to the Mac Studio's Ollama (skipped when one is already open)
if (-not (Test-Port '127.0.0.1' $TunnelPort)) {
    $ssh = "ssh -N -i `"$SshKey`" -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o BatchMode=yes -L ${TunnelPort}:127.0.0.1:11434 ${MacUser}@${MacHost}"
    Start-Process powershell -ArgumentList '-NoExit', '-Command', "`$host.UI.RawUI.WindowTitle='Course Eval - Mac Studio tunnel'; $ssh"
    $deadline = (Get-Date).AddSeconds(15)
    while (-not (Test-Port '127.0.0.1' $TunnelPort) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 500 }
}
try {
    $version = (Invoke-RestMethod "http://127.0.0.1:${TunnelPort}/api/version" -TimeoutSec 5).version
    Write-Host "Connected to the Mac Studio's Ollama $version through the SSH tunnel." -ForegroundColor Green
} catch {
    Write-Host "Could not reach Ollama through the SSH tunnel to ${MacUser}@${MacHost}." -ForegroundColor Yellow
    Write-Host 'Check the Mac Studio is on and on the same network, and look at the tunnel window for the error.'
    Write-Host 'If its address changed, run again with -MacHost <new ip>.'
    exit 1
}

# 2. Start the app's three parts, each in its own window (close a window to stop that part)
$modelEnv = if ($Model) { "`$env:OLLAMA_MODEL='$Model'; " } else { '' }
Start-Process powershell -ArgumentList '-NoExit', '-Command', "`$host.UI.RawUI.WindowTitle='Course Eval - text extraction'; Set-Location '$Main\OCR'; & '$Py' -m uvicorn main:app --host 127.0.0.1 --port 8000"
Start-Process powershell -ArgumentList '-NoExit', '-Command', "`$host.UI.RawUI.WindowTitle='Course Eval - app server'; `$env:OLLAMA_URL='$OllamaUrl'; $modelEnv Set-Location '$Main\CourseEvalApp\backend'; & '$Py' app.py"
Start-Process powershell -ArgumentList '-NoExit', '-Command', "`$host.UI.RawUI.WindowTitle='Course Eval - website'; Set-Location '$Main\CourseEvalApp\frontend'; npm run dev -- --port 5173 --strictPort"

# 3. Open the website once it is up
Start-Sleep -Seconds 6
Start-Process 'http://localhost:5173/course-eval-app/'
Write-Host 'Sign in with the local admin account, then on New analysis choose "Local model on the lab Mac Studio".'
