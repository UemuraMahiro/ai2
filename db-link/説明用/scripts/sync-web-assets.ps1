param(
    [string]$ProjectRoot = (Split-Path $PSScriptRoot),
    [switch]$ValidateOnly
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function Assert-PlainPath([string]$Path) {
    $current = [System.IO.Path]::GetFullPath($Path)
    while ($current) {
        if (Test-Path -LiteralPath $current) {
            $item = Get-Item -LiteralPath $current -Force
            if ($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) {
                throw "Linked asset path is not allowed: $current"
            }
        }
        $current = Split-Path $current -Parent
    }
}

function Get-AssetMap([string]$Directory) {
    $map = @{}
    if (-not (Test-Path -LiteralPath $Directory -PathType Container)) {
        throw "Asset directory is missing: $Directory"
    }
    Assert-PlainPath $Directory
    foreach ($item in Get-ChildItem -LiteralPath $Directory -Force) {
        if ($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) {
            throw "Linked asset is not allowed: $($item.FullName)"
        }
        if ($item.PSIsContainer) {
            if ($item.Name -cne 'assets') { throw "Unexpected asset directory: $($item.FullName)" }
            foreach ($asset in Get-ChildItem -LiteralPath $item.FullName -Force) {
                if ($asset.PSIsContainer -or ($asset.Attributes -band [System.IO.FileAttributes]::ReparsePoint)) {
                    throw "Nested or linked asset is not allowed: $($asset.FullName)"
                }
                $generated = $asset.Name -cmatch '^index-[A-Za-z0-9_-]+\.(js|css)$'
                if (-not $generated) {
                    throw "Unrecognized file; refusing to modify assets: $($asset.FullName)"
                }
                $map["assets\$($asset.Name)"] = (Get-FileHash -LiteralPath $asset.FullName -Algorithm SHA256 -ErrorAction Stop).Hash
            }
        } elseif ($item.Name -ceq 'index.html') {
            $map[$item.Name] = (Get-FileHash -LiteralPath $item.FullName -Algorithm SHA256 -ErrorAction Stop).Hash
        } elseif ($item.Name -cne '.gitkeep' -or $item.Length -ne 0) {
            throw "Unrecognized file; refusing to modify assets: $($item.FullName)"
        }
    }
    return $map
}

$root = [System.IO.Path]::GetFullPath($ProjectRoot)
$source = Join-Path $root 'frontend\dist'
$destination = Join-Path $root 'backend\web'
$manifestPath = Join-Path $root 'backend\web-assets-manifest.json'
Assert-PlainPath $source
Assert-PlainPath $destination
Assert-PlainPath $manifestPath
$previous = Get-AssetMap $destination
$registered = @{}
if (Test-Path -LiteralPath $manifestPath) {
    $manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($manifest.version -ne 1 -or $manifest.files -isnot [array]) {
        throw 'Invalid asset manifest schema.'
    }
    foreach ($entry in $manifest.files) {
        if ($entry.path -isnot [string] -or
            $entry.path -cnotmatch '^(index\.html|assets\\index-[A-Za-z0-9_-]+\.(js|css))$' -or
            $entry.sha256 -isnot [string] -or $entry.sha256 -cnotmatch '^[A-F0-9]{64}$' -or
            $registered.ContainsKey($entry.path)) {
            throw 'Invalid or duplicate asset manifest entry.'
        }
        $registered[$entry.path] = $entry.sha256
    }
} elseif ($previous.Count -ne 0) {
    throw 'Asset manifest missing for nonempty destination. Obtain approval for an exact path/SHA256 baseline; automatic adoption is forbidden.'
}
if ($registered.Count -ne $previous.Count) {
    throw 'Destination asset set differs from manifest; refusing to modify files.'
}
foreach ($relative in $previous.Keys) {
    if (-not $registered.ContainsKey($relative) -or $registered[$relative] -cne $previous[$relative]) {
        throw "Unregistered or manually modified asset; refusing to modify files: $relative"
    }
}
if ($ValidateOnly) {
    Write-Output 'Asset ownership preflight passed.'
    return
}
$expected = Get-AssetMap $source
if (-not $expected.ContainsKey('index.html') -or $expected.Count -lt 3) {
    throw 'Frontend output must include index.html and generated JS/CSS assets.'
}
if (-not @($expected.Keys | Where-Object { $_ -clike 'assets\*.js' }).Count -or
    -not @($expected.Keys | Where-Object { $_ -clike 'assets\*.css' }).Count) {
    throw 'Frontend output must include both generated JS and CSS.'
}

New-Item -ItemType Directory -Path (Join-Path $destination 'assets') -Force | Out-Null
foreach ($relative in $expected.Keys) {
    Copy-Item -LiteralPath (Join-Path $source $relative) -Destination (Join-Path $destination $relative) -Force
}
foreach ($relative in $previous.Keys) {
    if (-not $expected.ContainsKey($relative)) {
        Remove-Item -LiteralPath (Join-Path $destination $relative) -Force
    }
}
$actual = Get-AssetMap $destination
$currentSource = Get-AssetMap $source
if ($actual.Count -ne $expected.Count -or $currentSource.Count -ne $expected.Count) {
    throw 'Asset file sets changed during synchronization.'
}
foreach ($relative in $expected.Keys) {
    if ($actual[$relative] -cne $expected[$relative] -or $currentSource[$relative] -cne $expected[$relative]) {
        throw "Asset content mismatch: $relative"
    }
    Write-Output ("Asset SHA256: {0} {1}" -f $expected[$relative], $relative)
}
$entries = @($expected.Keys | Sort-Object | ForEach-Object {
    [ordered]@{ path = $_; sha256 = $expected[$_] }
})
$json = [ordered]@{ version = 1; files = $entries } | ConvertTo-Json -Depth 4
$temporary = $manifestPath + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'
$temporaryCreated = $false
try {
    $stream = [System.IO.File]::Open($temporary, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
    $temporaryCreated = $true
    try {
        $bytes = (New-Object System.Text.UTF8Encoding($false)).GetBytes($json)
        $stream.Write($bytes, 0, $bytes.Length)
        $stream.Flush($true)
    } finally { $stream.Dispose() }
    if (Test-Path -LiteralPath $manifestPath) {
        $backup = $temporary + '.backup'
        [System.IO.File]::Replace($temporary, $manifestPath, $backup)
        Remove-Item -LiteralPath $backup -Force
    } else {
        [System.IO.File]::Move($temporary, $manifestPath)
    }
} finally {
    if ($temporaryCreated -and (Test-Path -LiteralPath $temporary)) { Remove-Item -LiteralPath $temporary -Force }
}
Write-Output ("Assets synchronized: {0} files; .gitkeep is preserved and excluded from go:embed." -f $expected.Count)
