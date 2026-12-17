$ErrorActionPreference = 'Stop'
$checker = Join-Path $PSScriptRoot 'check-adoption.ps1'
$fixture = Join-Path ([System.IO.Path]::GetTempPath()) ('uem-adoption-test-' + [guid]::NewGuid().ToString('N'))
$ownsFixture = $false
$locked = $null

try {
    $null = New-Item -ItemType Directory -Path $fixture
    $ownsFixture = $true
    $files = @(
        'AGENTS.md', 'profile.md', 'docs\models.md', 'CLAUDE.md',
        '.github\copilot-instructions.md', '.vscode\settings.json',
        '.github\agents\pm-agent.agent.md', '.github\skills\uem-pm\SKILL.md',
        '.claude\settings.json', '.claude\agents\uem-pm.md', '.claude\skills\uem-pm\SKILL.md'
    )
    foreach ($relative in $files) {
        $path = Join-Path $fixture $relative
        $directory = Split-Path -Parent $path
        if (-not (Test-Path -LiteralPath $directory -PathType Container)) {
            $null = New-Item -ItemType Directory -Path $directory -Force
        }
        [System.IO.File]::WriteAllText($path, 'fixture content must not be read')
    }

    $locked = [System.IO.File]::Open((Join-Path $fixture 'profile.md'), 'Open', 'ReadWrite', 'None')
    $result = & $checker -ProjectRoot $fixture -ProfilePath 'profile.md' -ModelCatalogPath 'docs\models.md' -Hosts @('Copilot', 'Claude') -Roles @('uem-pm')
    if ($result -notmatch 'File contents.*were not checked') {
        throw 'Presence check did not report its limitation.'
    }
    $locked.Dispose()
    $locked = $null

    Remove-Item -LiteralPath (Join-Path $fixture '.claude\skills\uem-pm\SKILL.md')
    $failure = $null
    try {
        & $checker -ProjectRoot $fixture -ProfilePath 'profile.md' -ModelCatalogPath 'docs\models.md' -Hosts @('Copilot', 'Claude') -Roles @('uem-pm') | Out-Null
    } catch {
        $failure = $_.Exception.Message
    }
    if ($failure -notmatch 'Required files are missing or inaccessible') {
        throw 'Missing required file was not rejected.'
    }

    $failure = $null
    try {
        & $checker -ProjectRoot $fixture -ProfilePath '..\outside.md' -ModelCatalogPath 'docs\models.md' -Hosts 'Copilot' -Roles @('uem-pm') | Out-Null
    } catch {
        $failure = $_.Exception.Message
    }
    if ($failure -notmatch 'outside ProjectRoot') {
        throw 'A path outside the project was not rejected.'
    }

    $failure = $null
    try {
        & $checker -ProjectRoot $fixture -ProfilePath 'profile.md' -ModelCatalogPath 'docs\models.md' -Hosts 'Copilot' -Roles @('uem-unknown') | Out-Null
    } catch {
        $failure = $_.Exception.Message
    }
    if ($failure -notmatch 'Unknown role') {
        throw 'An unknown role was not rejected.'
    }
    Write-Output 'Adoption checker tests passed: locked content, missing file, outside path, unknown role.'
} finally {
    if ($null -ne $locked) {
        $locked.Dispose()
    }
    if ($ownsFixture -and (Test-Path -LiteralPath $fixture)) {
        Remove-Item -LiteralPath $fixture -Recurse -Force
    }
}
