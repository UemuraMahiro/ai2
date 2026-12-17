param(
    [Parameter(Mandatory = $true)][string]$GitleaksExe,
    [string]$ConfigPath
)

$ErrorActionPreference = 'Stop'
if (-not [System.IO.Path]::IsPathRooted($GitleaksExe) -or -not (Test-Path -LiteralPath $GitleaksExe -PathType Leaf)) {
    throw 'GitleaksExe must be the absolute path to an existing local executable.'
}
if ($ConfigPath -and (-not [System.IO.Path]::IsPathRooted($ConfigPath) -or -not (Test-Path -LiteralPath $ConfigPath -PathType Leaf))) {
    throw 'ConfigPath must be the absolute path to an existing local configuration.'
}

$fixture = Join-Path ([System.IO.Path]::GetTempPath()) ('uem-gitleaks-test-' + [guid]::NewGuid().ToString('N'))
$ownsFixture = $false
try {
    $null = New-Item -ItemType Directory -Path $fixture
    $ownsFixture = $true
    $target = Join-Path $fixture 'target'
    $null = New-Item -ItemType Directory -Path $target
    $inputPath = Join-Path $target 'fixture.txt'
    [System.IO.File]::WriteAllText($inputPath, 'This file contains no credentials.')

    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $rng.GetBytes($bytes)
    } finally {
        $rng.Dispose()
    }
    $fake = 'ghp_' + ([Convert]::ToBase64String($bytes).Replace('+', 'A').Replace('/', 'Z').Substring(0, 36))

    function Invoke-FixtureScan {
        param([string]$ReportPath)
        $start = New-Object System.Diagnostics.ProcessStartInfo
        $start.FileName = $GitleaksExe
        $start.WorkingDirectory = $fixture
        $start.UseShellExecute = $false
        $start.CreateNoWindow = $true
        $start.RedirectStandardOutput = $true
        $start.RedirectStandardError = $true
        $null = $start.EnvironmentVariables.Remove('GITLEAKS_CONFIG')
        $null = $start.EnvironmentVariables.Remove('GITLEAKS_CONFIG_TOML')
        $start.Arguments = 'dir --no-banner --no-color --log-level error --redact=100 --exit-code 23 --report-format json --report-path "' + $ReportPath + '" --gitleaks-ignore-path "' + $fixture + '"'
        if ($ConfigPath) {
            $start.Arguments += ' --config "' + $ConfigPath + '"'
        }
        $start.Arguments += ' "' + $target + '"'
        $process = [System.Diagnostics.Process]::Start($start)
        try {
            $stdout = $process.StandardOutput.ReadToEndAsync()
            $stderr = $process.StandardError.ReadToEndAsync()
            if (-not $process.WaitForExit(60000)) {
                Stop-Process -Id $process.Id
                throw 'Gitleaks timed out during the fixture check.'
            }
            $output = $stdout.Result + $stderr.Result
            if ($output.Contains($fake)) {
                throw 'Gitleaks output contained the synthetic secret; redaction check failed.'
            }
            $report = ''
            if (Test-Path -LiteralPath $ReportPath -PathType Leaf) {
                $report = [System.IO.File]::ReadAllText($ReportPath)
                if ($report.Contains($fake)) {
                    throw 'Gitleaks report contained the synthetic secret; redaction check failed.'
                }
            }
            return @{ ExitCode = $process.ExitCode; Report = $report }
        } finally {
            $process.Dispose()
        }
    }

    $clean = Invoke-FixtureScan (Join-Path $fixture 'clean.json')
    if ($clean.ExitCode -ne 0) {
        throw "Gitleaks clean fixture failed with exit code $($clean.ExitCode); detection is unverified."
    }
    if (-not [string]::IsNullOrWhiteSpace($clean.Report)) {
        $cleanFindings = ConvertFrom-Json -InputObject $clean.Report
        if ($null -ne $cleanFindings -and @($cleanFindings).Count -gt 0) {
            throw 'Gitleaks reported findings in the clean fixture.'
        }
    }

    [System.IO.File]::WriteAllText($inputPath, "token = `"$fake`"")
    $positive = Invoke-FixtureScan (Join-Path $fixture 'positive.json')
    if ($positive.ExitCode -ne 23 -or [string]::IsNullOrWhiteSpace($positive.Report)) {
        throw "Gitleaks did not confirm the synthetic fixture (exit code $($positive.ExitCode)); detection is unverified."
    }
    $findings = ConvertFrom-Json -InputObject $positive.Report
    $matched = @($findings | Where-Object { $_.File.Replace('/', '\') -eq $inputPath -and -not [string]::IsNullOrWhiteSpace($_.RuleID) })
    if ($matched.Count -eq 0) {
        throw 'Gitleaks report did not identify the synthetic fixture.'
    }
    foreach ($finding in $matched) {
        if ($finding.Secret -cne 'REDACTED' -or $finding.Match -cne 'REDACTED') {
            throw 'Gitleaks report fields were not fully redacted.'
        }
    }
    Write-Output 'Gitleaks fixture check passed: clean input, synthetic detection, and report field redaction.'
    Write-Output 'The full synthetic value was absent from stdout, stderr, and the report.'
    Write-Output 'This does not validate real project data, all secret types, or the effective host restrictions.'
} finally {
    if ($ownsFixture -and (Test-Path -LiteralPath $fixture)) {
        Remove-Item -LiteralPath $fixture -Recurse -Force
    }
}
