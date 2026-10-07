param(
    [int]$workers = 10,
    [int]$iterations = 200,
    [string]$target = "data/orders.json",
    [int]$maxAttempts = 100,
    [double]$lockTimeout = 5.0
)

$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$root = Split-Path -Parent $scriptDir
$python = Join-Path $root ".venv\Scripts\python.exe"
$script = Join-Path $root "scripts\harness_writer.py"

# ensure artifacts dir
$artifacts = Join-Path $root "artifacts\tests"
if (-not (Test-Path $artifacts)) { New-Item -ItemType Directory -Path $artifacts | Out-Null }

if ($workers -lt 1 -or $iterations -lt 1) {
    throw "workers and iterations must both be positive"
}

if ([System.IO.Path]::IsPathRooted($target)) {
    $targetPath = $target
} else {
    $targetPath = Join-Path $root $target
}

$procs = @()
$failed = $false
$initialTotal = 0
if (Test-Path $targetPath) {
    try {
        $initialDocument = Get-Content -Raw -Path $targetPath | ConvertFrom-Json
        if ($null -ne $initialDocument.orders) {
            $initialTotal = @($initialDocument.orders).Count
        }
    } catch {
        Write-Error "Existing harness target is not valid JSON: $targetPath`: $_"
        exit 1
    }
}

for ($i=0; $i -lt $workers; $i++) {
    $log = Join-Path $artifacts "harness_$i.log"
    $args = "`"$script`" --target `"$targetPath`" --iterations $iterations --max-attempts $maxAttempts --lock-timeout $lockTimeout --log `"$log`""
    try {
        $p = Start-Process -FilePath $python -ArgumentList $args -NoNewWindow -PassThru
        $p.Handle | Out-Null
        $procs += @{ proc = $p; log = $log }
        Write-Host "started pid=$($p.Id) log=$log"
    } catch {
        Write-Warning ("failed to start worker {0}: {1}" -f $i, $_)
        foreach ($started in $procs) {
            if ($started.proc -and -not $started.proc.HasExited) {
                Stop-Process -Id $started.proc.Id -Force
            }
        }
        exit 1
    }
}

# wait
foreach ($entry in $procs) {
    if ($entry.proc) {
        $entry.proc.WaitForExit()
        Write-Host "proc $($entry.proc.Id) exited with code $($entry.proc.ExitCode)"
        if ($entry.proc.ExitCode -ne 0) {
            $failed = $true
        }
    }
}

Write-Host "All workers finished. Collected logs in $artifacts"
if ($failed) {
    exit 1
}

$expectedTotal = $initialTotal + ($workers * $iterations)
foreach ($entry in $procs) {
    $written = @(Get-Content -Path $entry.log | Where-Object { $_ -match '\swrote$' }).Count
    if ($written -ne $iterations) {
        Write-Error "Worker log $($entry.log) recorded $written writes; expected $iterations"
        exit 1
    }
}

try {
    $document = Get-Content -Raw -Path $targetPath | ConvertFrom-Json
    $actualTotal = @($document.orders).Count
} catch {
    Write-Error "Could not validate harness output at $targetPath`: $_"
    exit 1
}

Write-Host "validated orders=$actualTotal expected=$expectedTotal"
if ($actualTotal -ne $expectedTotal) {
    Write-Error "Harness data count mismatch: got $actualTotal, expected $expectedTotal"
    exit 1
}
