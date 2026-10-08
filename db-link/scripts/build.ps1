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
    $candidate = Get-ChildItem -LiteralPath $toolchains -Directory |
        Where-Object { $_.Name -match '^node-v24\.\d+\.\d+-win-x64$' } |
        Sort-Object { [version]($_.Name -replace '^node-v|-win-x64$', '') } -Descending |
        Select-Object -First 1
    if (-not $candidate) { throw 'Node.js 24 LTS is not installed in the development toolchain folder.' }
    $NodeDirectory = $candidate.FullName
}
if (-not (Test-Path -LiteralPath $GoExe)) { throw 'Go executable not found. Supply -GoExe.' }
$node = Join-Path $NodeDirectory 'node.exe'
$npm = Join-Path $NodeDirectory 'node_modules\npm\bin\npm-cli.js'
if (-not (Test-Path -LiteralPath $node)) { throw 'Node executable not found. Supply -NodeDirectory.' }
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
if ($LASTEXITCODE -ne 0 -or $version -notmatch '^v24\.') { throw 'Node.js 24 is required.' }
Push-Location (Join-Path $root 'frontend')
try {
    & $node $npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw 'TypeScript check failed.' }
    & $node $npm run build
    if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' }
} finally { Pop-Location }
$source = Join-Path $root 'frontend\dist'
$destination = Join-Path $root 'backend\web'
if (-not (Test-Path -LiteralPath (Join-Path $source 'index.html'))) { throw 'Frontend index.html is missing.' }
New-Item -ItemType Directory -Path $destination -Force | Out-Null
Copy-Item -Path (Join-Path $source '*') -Destination $destination -Recurse -Force
New-Item -ItemType Directory -Path (Join-Path $root 'build') -Force | Out-Null
Push-Location (Join-Path $root 'backend')
try {
    & $GoExe vet .
    if ($LASTEXITCODE -ne 0) { throw 'Go vet failed.' }
    & $GoExe build -trimpath -o (Join-Path $root 'build\db-link.exe') .
    if ($LASTEXITCODE -ne 0) { throw 'Go build failed.' }
} finally { Pop-Location }
Write-Output ('Built: ' + (Join-Path $root 'build\db-link.exe'))
