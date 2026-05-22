# Windows PowerShell wrapper for `make demo`. Use this on machines without make.
#   .\scripts\demo.ps1
#
# Equivalent to: docker compose build && docker compose up -d && node scripts/wait-ready.mjs && node scripts/demo-curl.mjs

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot

Push-Location $repoRoot
try {
    Write-Host "==> docker compose build" -ForegroundColor Cyan
    docker compose build
    if ($LASTEXITCODE -ne 0) { throw "build failed" }

    Write-Host "==> docker compose up -d" -ForegroundColor Cyan
    docker compose up -d
    if ($LASTEXITCODE -ne 0) { throw "up failed" }

    Write-Host "==> wait-ready" -ForegroundColor Cyan
    node scripts/wait-ready.mjs
    if ($LASTEXITCODE -ne 0) { throw "service did not become ready" }

    Write-Host "==> demo curls" -ForegroundColor Cyan
    node scripts/demo-curl.mjs
} finally {
    Pop-Location
}
