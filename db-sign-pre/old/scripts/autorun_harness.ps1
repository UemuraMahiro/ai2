param(
    [int]$workers = 4,
    [int]$iterations = 50
)

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$root = Split-Path -Parent $scriptDir

Write-Host "Repository root: $root"

$confirm = Read-Host "この操作はリポジトリ配下の python.exe プロセスを強制終了します。実行する場合は YES と入力してください"
if ($confirm -ne 'YES') {
    Write-Host 'ユーザーにより中止されました。'
    exit 1
}

# 対象プロセスを検索（コマンドラインにリポジトリパスを含む python.exe）
$procs = Get-CimInstance Win32_Process -Filter "Name='python.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine -match [regex]::Escape($root) }
if ($procs) {
    Write-Host "Stopping matching python processes..."
    foreach ($p in $procs) {
        Write-Host "Stopping PID=$($p.ProcessId) CmdLine=$($p.CommandLine)"
        try { Stop-Process -Id $p.ProcessId -Force -ErrorAction Stop } catch { Write-Warning "Could not stop $($p.ProcessId): $_" }
    }
} else {
    Write-Host "No matching python processes found."
}

# 実行ハーネスを呼ぶ
$harness = Join-Path $scriptDir "run_harness.ps1"
if (-not (Test-Path $harness)) {
    Write-Error "run_harness.ps1 が見つかりません: $harness"
    exit 2
}

Write-Host "Starting harness: workers=$workers iterations=$iterations"
& $harness -workers $workers -iterations $iterations

Write-Host "Completed. ログは artifacts/tests/harness_*.log を確認してください。"
