#Requires -Version 5.1

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$executable = Join-Path $root 'build\db-link.exe'

if (-not (Test-Path -LiteralPath $executable -PathType Leaf)) {
    throw 'build\db-link.exe was not found. Run scripts\build.ps1 before starting the server.'
}

Write-Host 'Server URL: http://127.0.0.1:8765'
Write-Host 'Keep this terminal open. Press Ctrl+C to stop the server.'
& $executable
exit $LASTEXITCODE
