param(
    [Parameter(Mandatory = $true)][string]$Source,
    [Parameter(Mandatory = $true)][string]$Fixture,
    [Parameter(Mandatory = $true)][string]$Scenario
)
$ErrorActionPreference = 'Stop'
$unitBuildState = @{
    trace = (New-Object 'System.Collections.Generic.List[string]')
    selections = (New-Object 'System.Collections.Generic.List[string]')
    output = (New-Object 'System.Collections.Generic.List[string]')
    environment = @{}
}
$before = (Get-Location).Path
Microsoft.PowerShell.Management\New-Item -ItemType Directory -Path (Microsoft.PowerShell.Management\Join-Path $Fixture 'scripts') -Force | Out-Null
foreach ($directory in @('frontend', 'backend')) {
    Microsoft.PowerShell.Management\New-Item -ItemType Directory -Path (Microsoft.PowerShell.Management\Join-Path $Fixture $directory) -Force | Out-Null
}
$copy = Microsoft.PowerShell.Management\Join-Path $Fixture 'scripts\build.ps1'
Microsoft.PowerShell.Management\Copy-Item -LiteralPath $Source -Destination $copy

# Only external tool calls and the synchronization boundary are replaced.
function Join-Path {
    param([string]$Path, [string]$ChildPath)
    if ($ChildPath -eq 'node.exe') {
        $unitBuildState.selections.Add((Microsoft.PowerShell.Management\Join-Path $Path $ChildPath))
        return 'Invoke-UnitNode'
    }
    if ($ChildPath -eq 'go1.27.1\go\bin\go.exe') {
        $unitBuildState.selections.Add((Microsoft.PowerShell.Management\Join-Path $Path $ChildPath))
        return 'Invoke-UnitGo'
    }
    if ($ChildPath -eq 'sync-web-assets.ps1') { return 'Invoke-UnitSync' }
    Microsoft.PowerShell.Management\Join-Path $Path $ChildPath
}
function Test-Path {
    param([string]$LiteralPath, [string]$PathType)
    if ($LiteralPath -eq 'Invoke-UnitGo') { return $Scenario -ne 'missing-go' }
    if ($LiteralPath -eq 'Invoke-UnitNode') { return $Scenario -ne 'missing-node' }
    if ($LiteralPath.EndsWith('npm-cli.js')) { return $Scenario -ne 'missing-npm' }
    Microsoft.PowerShell.Management\Test-Path @PSBoundParameters
}
function Invoke-UnitGo {
    $unitBuildState.trace.Add('go:' + ($args -join ' '))
    $global:LASTEXITCODE = 0
    if ($args[0] -eq 'version') {
        if ($Scenario -eq 'go-exit') { $global:LASTEXITCODE = 9 }
        if ($Scenario -eq 'wrong-go') { return 'go version go1.26.9 windows/amd64' }
        return 'go version go1.27.3 windows/amd64'
    }
    if ($args[0] -eq 'vet' -and $Scenario -eq 'vet-fail') { $global:LASTEXITCODE = 9 }
    if ($args[0] -eq 'build' -and $Scenario -eq 'go-build-fail') { $global:LASTEXITCODE = 9 }
}
function Invoke-UnitNode {
    $global:LASTEXITCODE = 0
    if ($args[0] -eq '--version') {
        $unitBuildState.trace.Add('node:version')
        if ($Scenario -eq 'node-exit') { $global:LASTEXITCODE = 9 }
        if ($Scenario -eq 'wrong-node') { return 'v24.21.0' }
        return 'v20.13.1'
    }
    if ($args[1] -eq '--version') {
        $unitBuildState.trace.Add('npm:version')
        if ($Scenario -eq 'npm-exit') { $global:LASTEXITCODE = 9 }
        if ($Scenario -eq 'wrong-npm') { return '10.5.3' }
        return '10.5.2'
    }
    $step = $args[2]
    $unitBuildState.trace.Add('npm:' + $step)
    if ($step -eq 'typecheck' -and $Scenario -eq 'typecheck-fail') { $global:LASTEXITCODE = 9 }
    if ($step -eq 'build' -and $Scenario -eq 'frontend-fail') { $global:LASTEXITCODE = 9 }
}
function Invoke-UnitSync {
    param([string]$ProjectRoot, [switch]$ValidateOnly)
    if ($ValidateOnly) { $unitBuildState.trace.Add('sync:preflight') } else { $unitBuildState.trace.Add('sync:copy') }
    foreach ($name in @('GOTOOLCHAIN', 'GOPROXY', 'GOSUMDB', 'GOOS', 'GOARCH', 'CGO_ENABLED', 'PATH')) {
        $unitBuildState.environment[$name] = [Environment]::GetEnvironmentVariable($name)
    }
    if ($ValidateOnly -and $Scenario -eq 'preflight-fail') { throw 'unit preflight denied' }
    if (-not $ValidateOnly -and $Scenario -eq 'sync-fail') { throw 'unit sync denied' }
}
$failure = $null
try {
    if ($Scenario -eq 'default-tools') {
        & $copy | ForEach-Object { $unitBuildState.output.Add([string]$_) }
    } else {
        & $copy -GoExe 'Invoke-UnitGo' -NodeDirectory (Microsoft.PowerShell.Management\Join-Path $Fixture 'explicit-node') |
            ForEach-Object { $unitBuildState.output.Add([string]$_) }
    }
} catch { $failure = $_.Exception.Message }
$result = @{
    error = $failure
    trace = @($unitBuildState.trace.ToArray())
    selections = @($unitBuildState.selections.ToArray())
    environment = $unitBuildState.environment
    output = @($unitBuildState.output.ToArray())
    locationBefore = $before
    locationAfter = (Get-Location).Path
}
Write-Output ('UNIT_RESULT:' + ($result | ConvertTo-Json -Depth 6 -Compress))
