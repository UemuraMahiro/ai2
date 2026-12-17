param(
    [Parameter(Mandatory = $true)][string]$ProjectRoot,
    [Parameter(Mandatory = $true)][string]$ProfilePath,
    [Parameter(Mandatory = $true)][string]$ModelCatalogPath,
    [Parameter(Mandatory = $true)][ValidateSet('Copilot', 'Claude')][string[]]$Hosts,
    [Parameter(Mandatory = $true)][string[]]$Roles
)

$ErrorActionPreference = 'Stop'
$agentFiles = @{
    'uem-pm' = 'pm-agent.agent.md'
    'uem-requirements' = 'requirements-agent.agent.md'
    'uem-tech-investigator' = 'tech-investigator-agent.agent.md'
    'uem-designer' = 'designer-agent.agent.md'
    'uem-implementer' = 'implementer-agent.agent.md'
    'uem-review' = 'reviewer-agent.agent.md'
    'uem-test-create' = 'test-author-agent.agent.md'
    'uem-test-review' = 'test-reviewer-agent.agent.md'
    'uem-test-run' = 'test-runner-agent.agent.md'
    'uem-root-cause' = 'root-cause-agent.agent.md'
    'uem-security-privacy-review' = 'security-privacy-review-agent.agent.md'
    'uem-legal-research' = 'legal-research-agent.agent.md'
    'uem-legal-cross-check' = 'legal-cross-check-agent.agent.md'
    'uem-release-preparer' = 'release-preparer-agent.agent.md'
    'uem-game-design' = 'game-designer-agent.agent.md'
    'uem-playtest-analyst' = 'playtest-analyst-agent.agent.md'
    'uem-mod-compatibility' = 'mod-compatibility-agent.agent.md'
    'uem-learning-coach' = 'learning-coach-agent.agent.md'
}

if ($ProjectRoot -notmatch '^(?:[A-Za-z]:[\\/]|\\\\)') {
    throw 'ProjectRoot must be an absolute path.'
}
$root = [System.IO.Path]::GetFullPath($ProjectRoot)
$rootPrefix = $root.TrimEnd('\', '/') + [System.IO.Path]::DirectorySeparatorChar
if (-not (Test-Path -LiteralPath $root -PathType Container)) {
    throw 'ProjectRoot is missing or inaccessible.'
}
foreach ($role in $Roles) {
    if (-not $agentFiles.ContainsKey($role) -or $role -cnotmatch '^uem-[a-z]+(?:-[a-z]+)*$') {
        throw "Unknown role: $role"
    }
}

function Get-ProjectPath {
    param([string]$RelativePath)
    if ([string]::IsNullOrWhiteSpace($RelativePath) -or [System.IO.Path]::IsPathRooted($RelativePath)) {
        throw 'ProfilePath and ModelCatalogPath must be relative to ProjectRoot.'
    }
    $path = [System.IO.Path]::GetFullPath((Join-Path $root $RelativePath))
    if (-not $path.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw 'A requested path is outside ProjectRoot.'
    }
    return $path
}

$required = @(
    (Join-Path $root 'AGENTS.md'),
    (Get-ProjectPath $ProfilePath),
    (Get-ProjectPath $ModelCatalogPath)
)
foreach ($hostName in $Hosts | Select-Object -Unique) {
    if ($hostName -eq 'Copilot') {
        $required += (Join-Path $root '.github\copilot-instructions.md')
        $required += (Join-Path $root '.vscode\settings.json')
        foreach ($role in $Roles | Select-Object -Unique) {
            $required += (Join-Path $root (Join-Path '.github\agents' $agentFiles[$role]))
            $required += (Join-Path $root (Join-Path (Join-Path '.github\skills' $role) 'SKILL.md'))
        }
    } else {
        $required += (Join-Path $root 'CLAUDE.md')
        $required += (Join-Path $root '.claude\settings.json')
        foreach ($role in $Roles | Select-Object -Unique) {
            $required += (Join-Path $root (Join-Path '.claude\agents' ($role + '.md')))
            $required += (Join-Path $root (Join-Path (Join-Path '.claude\skills' $role) 'SKILL.md'))
        }
    }
}

$missing = @($required | Select-Object -Unique | Where-Object { -not (Test-Path -LiteralPath $_ -PathType Leaf) })
if ($missing.Count -gt 0) {
    foreach ($path in $missing) {
        Write-Output "Missing or inaccessible: $path"
    }
    throw 'Required files are missing or inaccessible.'
}
Write-Output 'Required files exist. File contents, effective permissions, and host behavior were not checked.'
