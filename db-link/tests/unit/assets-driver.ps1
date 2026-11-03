param(
    [Parameter(Mandatory = $true)][string]$Source,
    [Parameter(Mandatory = $true)][string]$Fixture,
    [string]$Fault = '',
    [switch]$ValidateOnly
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$unitAssetState = @{ hashCalls = 0; output = (New-Object 'System.Collections.Generic.List[string]') }
function Copy-Item {
    param([string]$LiteralPath, [string]$Destination, [switch]$Force)
    if ($Fault -eq 'copy') { throw 'unit copy denied' }
    Microsoft.PowerShell.Management\Copy-Item @PSBoundParameters
}
function Get-FileHash {
    [CmdletBinding()]
    param([string]$LiteralPath, [string]$Algorithm)
    $unitAssetState.hashCalls++
    if ($Fault -eq 'read') { throw 'unit read denied' }
    $value = Microsoft.PowerShell.Utility\Get-FileHash -LiteralPath $LiteralPath -Algorithm $Algorithm
    if ($Fault -eq 'post-copy-hash' -and $unitAssetState.hashCalls -gt 6) {
        $value.Hash = 'F' * 64
    }
    return $value
}
function Get-Item {
    param([string]$LiteralPath, [switch]$Force)
    $item = Microsoft.PowerShell.Management\Get-Item @PSBoundParameters
    if ($Fault -eq 'linked-path' -and $LiteralPath -eq (Join-Path $Fixture 'backend\web')) {
        return [PSCustomObject]@{ Attributes = [System.IO.FileAttributes]::ReparsePoint }
    }
    return $item
}
function Get-ChildItem {
    param([string]$LiteralPath, [switch]$Force)
    $items = @(Microsoft.PowerShell.Management\Get-ChildItem @PSBoundParameters)
    foreach ($item in $items) {
        if ($Fault -eq 'linked-asset' -and $item.Name -eq 'index-old.js') {
            [PSCustomObject]@{ Attributes = [System.IO.FileAttributes]::ReparsePoint; FullName = $item.FullName; PSIsContainer = $false }
        } else { $item }
    }
}
try {
    & $Source -ProjectRoot $Fixture -ValidateOnly:$ValidateOnly |
        ForEach-Object { $unitAssetState.output.Add([string]$_) }
    $failure = $null
    $failureId = $null
} catch {
    $failure = $_.Exception.Message
    $failureId = $_.FullyQualifiedErrorId
}
Write-Output ('UNIT_RESULT:' + (@{ error = $failure; errorId = $failureId; output = @($unitAssetState.output.ToArray()) } | ConvertTo-Json -Compress))
