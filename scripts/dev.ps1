# Stellar Intent Solver — API + reference solver + frontend
# Usage: .\scripts\dev.ps1

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot\..

Write-Host "==> Stellar Intent Solver" -ForegroundColor Cyan
Write-Host "    Frontend  http://127.0.0.1:3001"
Write-Host "    API       http://127.0.0.1:8787/health"
Write-Host ""

if (-not (Test-Path node_modules)) { npm install }
npm run dev
