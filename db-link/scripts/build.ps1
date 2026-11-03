param(
    [string]$GoExe,
    [string]$NodeDirectory
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$toolchains = Join-Path $env:LOCALAPPDATA 'db-link-development\toolchains'
if (-not $GoExe) {
    $GoExe = Join-Path $toolchains 'go1.27.1\go\bin\go.exe'
}
if (-not $NodeDirectory) {
    $NodeDirectory = Join-Path $toolchains 'node-v20.13.1-win-x64'
}
if (-not (Test-Path -LiteralPath $GoExe -PathType Leaf)) { throw 'Go executable not found. Supply -GoExe.' }
$NodeDirectory = [System.IO.Path]::GetFullPath($NodeDirectory)
$node = Join-Path $NodeDirectory 'node.exe'
$npm = Join-Path $NodeDirectory 'node_modules\npm\bin\npm-cli.js'
if (-not (Test-Path -LiteralPath $node -PathType Leaf)) { throw 'Node executable not found. Supply -NodeDirectory.' }
if (-not (Test-Path -LiteralPath $npm -PathType Leaf)) { throw 'npm CLI not found in NodeDirectory.' }
$env:PATH = $NodeDirectory + ';' + (Split-Path $GoExe) + ';' + $env:PATH
$env:GOTOOLCHAIN = 'local'
$env:GOPROXY = 'off'
$env:GOSUMDB = 'off'
$env:GOOS = 'windows'
$env:GOARCH = 'amd64'
$env:CGO_ENABLED = '0'
$version = & $GoExe version
if ($LASTEXITCODE -ne 0 -or $version -notmatch 'go1\.27\.') { throw 'Go 1.27 is required.' }
$version = & $node --version
if ($LASTEXITCODE -ne 0 -or $version -cne 'v20.13.1') { throw 'Node.js 20.13.1 is required.' }
$version = & $node $npm --version
if ($LASTEXITCODE -ne 0 -or $version -cne '10.5.2') { throw 'npm 10.5.2 is required.' }
& (Join-Path $PSScriptRoot 'sync-web-assets.ps1') -ProjectRoot $root -ValidateOnly
Push-Location (Join-Path $root 'frontend')
try {
    & $node $npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw 'TypeScript check failed.' }
    & $node $npm run build
    if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' }
} finally { Pop-Location }
& (Join-Path $PSScriptRoot 'sync-web-assets.ps1') -ProjectRoot $root
New-Item -ItemType Directory -Path (Join-Path $root 'build') -Force | Out-Null
Push-Location (Join-Path $root 'backend')
try {
    & $GoExe vet .
    if ($LASTEXITCODE -ne 0) { throw 'Go vet failed.' }
    & $GoExe build -trimpath -o (Join-Path $root 'build\db-link.exe') .
    if ($LASTEXITCODE -ne 0) { throw 'Go build failed.' }
} finally { Pop-Location }
Write-Output ('Built: ' + (Join-Path $root 'build\db-link.exe'))
