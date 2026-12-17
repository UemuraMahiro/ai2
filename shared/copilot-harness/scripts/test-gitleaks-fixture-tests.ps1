param([Parameter(Mandatory = $true)][string]$GitleaksExe)

$ErrorActionPreference = 'Stop'
$check = Join-Path $PSScriptRoot 'test-gitleaks-fixture.ps1'
& $check -GitleaksExe $GitleaksExe | Out-Null

$config = Join-Path ([System.IO.Path]::GetTempPath()) ('uem-gitleaks-config-' + [guid]::NewGuid().ToString('N') + '.toml')
$created = $false
try {
    $stream = [System.IO.File]::Open($config, 'CreateNew', 'Write', 'None')
    $created = $true
    try {
        $writer = New-Object System.IO.StreamWriter($stream)
        try {
            $writer.Write("[[rules]]`nid = 'no-matching-rule'`ndescription = 'fixture'`nregex = '''NO_MATCH_UNIQUE_VALUE'''`n")
        } finally {
            $writer.Dispose()
        }
    } finally {
        $stream.Dispose()
    }
    $failure = $null
    try {
        & $check -GitleaksExe $GitleaksExe -ConfigPath $config | Out-Null
    } catch {
        $failure = $_.Exception.Message
    }
    if ($failure -notmatch 'did not confirm the synthetic fixture') {
        throw 'A scanner configuration that misses the fixture was not rejected.'
    }
    Write-Output 'Gitleaks fixture tests passed: detection succeeds and a non-detecting configuration fails.'
} finally {
    if ($created -and (Test-Path -LiteralPath $config)) {
        Remove-Item -LiteralPath $config -Force
    }
}
