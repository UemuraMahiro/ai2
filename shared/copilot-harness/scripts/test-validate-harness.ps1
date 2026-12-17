$ErrorActionPreference = 'Stop'

$source = Split-Path -Parent $PSScriptRoot
$fixture = Join-Path ([System.IO.Path]::GetTempPath()) ('uem-harness-validation-' + [guid]::NewGuid().ToString('N'))
$ownsFixture = $false
$negativeCount = 0
$positiveCount = 0

try {
    $null = New-Item -ItemType Directory -Path $fixture
    $ownsFixture = $true
    Copy-Item -LiteralPath (Join-Path $source 'README.md') -Destination $fixture
    Copy-Item -LiteralPath (Join-Path $source 'docs') -Destination $fixture -Recurse
    Copy-Item -LiteralPath (Join-Path $source 'templates') -Destination $fixture -Recurse
    $null = New-Item -ItemType Directory -Path (Join-Path $fixture 'scripts')
    Copy-Item -LiteralPath (Join-Path $source 'scripts\validate-harness.ps1') -Destination (Join-Path $fixture 'scripts')
    $validator = Join-Path $fixture 'scripts\validate-harness.ps1'
    & $validator | Out-Null

    function Assert-Rejected {
        param([string]$Path, [scriptblock]$Change, [string]$Expected)

        $original = [System.IO.File]::ReadAllText($Path)
        try {
            $modified = & $Change $original
            if ($modified -ceq $original) {
                throw "Test fixture did not change: $Path"
            }
            [System.IO.File]::WriteAllText($Path, $modified, (New-Object System.Text.UTF8Encoding($false)))
            $failure = $null
            try {
                & $validator | Out-Null
            } catch {
                $failure = $_.Exception.Message
            }
            if ($null -eq $failure -or -not $failure.Contains($Expected)) {
                throw "Validator did not reject fixture with expected error: $Expected"
            }
            $script:negativeCount++
        } finally {
            [System.IO.File]::WriteAllText($Path, $original, (New-Object System.Text.UTF8Encoding($false)))
        }
    }

    function Assert-Accepted {
        param([string]$Path, [scriptblock]$Change)

        $original = [System.IO.File]::ReadAllText($Path)
        try {
            $modified = & $Change $original
            if ($modified -ceq $original) {
                throw "Test fixture did not change: $Path"
            }
            [System.IO.File]::WriteAllText($Path, $modified, (New-Object System.Text.UTF8Encoding($false)))
            & $validator | Out-Null
            $script:positiveCount++
        } finally {
            [System.IO.File]::WriteAllText($Path, $original, (New-Object System.Text.UTF8Encoding($false)))
        }
    }

    $agent = Join-Path $fixture 'templates\agents\pm-agent.agent.md'
    Assert-Rejected $agent { param($text) $text.Replace('name: uem-pm', "name: uem-pm`nname: duplicate") } "field 'name' is missing or duplicated"
    Assert-Rejected $agent { param($text) $text.Replace('name: uem-pm', 'name: ') } "field 'name' is empty"
    Assert-Rejected $agent { param($text) $text -replace '(?m)^description:[^\r\n]*', 'description: ' } "field 'description' is empty"
    Assert-Rejected $agent { param($text) $text.Replace('user-invocable: true', 'user-invocable: false') } 'must be user-invocable'
    Assert-Rejected $agent { param($text) $text.Replace('user-invocable: true', 'user-invocable: "true"') } 'must be user-invocable'
    Assert-Rejected $agent { param($text) $text.Replace('tools: [read, search, agent, edit]', 'tools: read, search, agent, edit') } 'tools must be a non-empty inline list'
    Assert-Rejected $agent { param($text) $text.Replace('tools: [read, search, agent, edit]', 'tools: "[read, search, agent, edit]"') } 'tools must be a non-empty inline list'
    Assert-Rejected $agent { param($text) $text.Replace('tools: [read, search, agent, edit]', 'tools: [read, , agent, edit]') } 'tools contain empty or duplicate entries'
    Assert-Rejected $agent { param($text) $text.Replace('tools: [read, search, agent, edit]', 'tools: [read, search, agent, edit, edit]') } 'tools contain empty or duplicate entries'
    Assert-Rejected $agent { param($text) $text.Replace('tools: [read, search, agent, edit]', 'tools: [read, search, agent, edit"]') } 'tools contain invalid entries'
    Assert-Accepted $agent { param($text) $text.Replace('tools: [read, search, agent, edit]', "tools: [read, 'search', agent, edit]") }
    Assert-Rejected $agent { param($text) $text.Replace('tools: [read, search, agent, edit]', 'tools: [read, search, edit]') } 'is missing required tool: uem-pm (agent)'
    $claudePm = Join-Path $fixture 'templates\claude\agents\uem-pm.md'
    Assert-Rejected $claudePm { param($text) $text.Replace('tools: Read, Grep, Glob, Edit, Write, Agent', 'tools: Read, Grep, Glob, Edit, Write') } 'is missing required tool: uem-pm (Agent)'
    Assert-Rejected $claudePm { param($text) $text.Replace('tools: Read, Grep, Glob, Edit, Write, Agent', 'tools: Read, Grep, Glob, Edit, Write, "Agent') } 'tools contain invalid entries'
    Assert-Rejected $claudePm { param($text) $text.Replace('tools: Read, Grep, Glob, Edit, Write, Agent', 'tools: [[Read, Grep, Glob, Edit, Write, Agent]]') } 'tools contain invalid entries'

    $runner = Join-Path $fixture 'templates\agents\test-runner-agent.agent.md'
    Assert-Rejected $runner { param($text) $text.Replace('tools: [read, search, execute]', 'tools: [read, search]') } 'is missing required tool: uem-test-run (execute)'
    $claudeRunner = Join-Path $fixture 'templates\claude\agents\uem-test-run.md'
    Assert-Rejected $claudeRunner { param($text) $text.Replace('tools: Read, Grep, Glob, Bash', 'tools: Read, Grep, Glob') } 'is missing required tool: uem-test-run (Bash)'
    $claudeAuthor = Join-Path $fixture 'templates\claude\agents\uem-test-create.md'
    Assert-Rejected $claudeAuthor { param($text) $text.Replace('tools: Read, Grep, Glob, Edit, Write', 'tools: Read, Grep, Glob, Edit') } 'is missing required tool: uem-test-create (Write)'
    $author = Join-Path $fixture 'templates\agents\test-author-agent.agent.md'
    Assert-Rejected $author { param($text) $text.Replace('tools: [read, search, edit]', 'tools: [read, search]') } 'is missing required tool: uem-test-create (edit)'
    Assert-Rejected $author { param($text) $text.Replace('tools: [read, search, edit]', 'tools: [read, search, edit, execute]') } 'has an unapproved tool: uem-test-create (execute)'
    Assert-Rejected $claudeAuthor { param($text) $text.Replace('tools: Read, Grep, Glob, Edit, Write', 'tools: Read, Grep, Glob, Edit, Write, Bash') } 'has an unapproved tool: uem-test-create (Bash)'
    Assert-Rejected $claudeAuthor { param($text) $text.Replace('tools: Read, Grep, Glob, Edit, Write', 'tools: Read, Grep, Glob, Edit, Write, Agent') } 'has an unapproved tool: uem-test-create (Agent)'
    $implementer = Join-Path $fixture 'templates\agents\implementer-agent.agent.md'
    Assert-Rejected $implementer { param($text) $text.Replace('tools: [read, search, edit, execute]', 'tools: [read, search, edit]') } 'is missing required tool: uem-implementer (execute)'
    $claudeLegal = Join-Path $fixture 'templates\claude\agents\uem-legal-research.md'
    Assert-Rejected $claudeLegal { param($text) $text.Replace('tools: Read, Grep, Glob, WebSearch, WebFetch', 'tools: Read, Grep, Glob, WebSearch') } 'is missing required tool: uem-legal-research (WebFetch)'
    Assert-Rejected $claudeLegal { param($text) $text.Replace('model: inherit', 'model: INHERIT') } 'must inherit the selected model'

    $skill = Join-Path $fixture 'templates\skills\uem-pm\SKILL.md'
    Assert-Rejected $skill { param($text) $text.Replace('name: uem-pm', 'name: UEM-PM') } 'Skill name does not match its directory'
    Assert-Rejected $skill { param($text) $text.Replace('name: uem-pm', "name: uem-pm`nuser-invocable: false") } 'Skill must be user-invocable'
    Assert-Rejected $skill { param($text) $text.Replace('name: uem-pm', "name: uem-pm`nuser-invocable: true`nuser-invocable: false") } "field 'user-invocable' is missing or duplicated"
    Assert-Rejected $skill { param($text) $text.Replace('disable-model-invocation: true', "disable-model-invocation: true`ndisable-model-invocation: false") } "field 'disable-model-invocation' is missing or duplicated"
    Assert-Rejected $skill { param($text) $text.Replace('disable-model-invocation: true', 'disable-model-invocation: "true"') } 'must require explicit invocation'
    $claudeSkill = Join-Path $fixture 'templates\claude\skills\uem-pm\SKILL.md'
    Assert-Rejected $claudeSkill { param($text) $text.Replace('context: fork', "context: fork`ncontext: other") } "field 'context' is missing or duplicated"

    $settings = Join-Path $fixture 'templates\claude\settings.json'
    Assert-Rejected $settings { param($text) $text.Replace('"WebFetch",', '') } 'must ask before tool calls: WebFetch'
    Assert-Rejected $settings { param($text) $text.Replace('"Write"', '"OtherWrite"') } 'must ask before tool calls: Write'
    Assert-Rejected $settings { param($text) $text.Replace('"Write"', '"write"') } 'must ask before tool calls: Write'
    Assert-Rejected $settings { param($text) $text.Replace('"defaultMode": "default"', '"defaultMode": "DEFAULT"') } 'default permission mode must be default'
    Assert-Rejected $settings { param($text) $text.Replace('"Read(./.env)",', '') } 'missing a template deny rule: Read(./.env)'
    Assert-Rejected $settings { param($text) $text.Replace('"Read(./.env)"', '"read(./.env)"') } 'missing a template deny rule: Read(./.env)'
    Assert-Rejected $settings { param($text) $text.Replace('"defaultMode": "default",', '"defaultMode": "default", "allow": ["Bash"],') } 'must not contain automatic allow rules'
    Assert-Rejected $settings { param($text) $text.Replace('"defaultMode": "default",', '"defaultMode": "default", "allow": [null],') } 'allow must be an array of non-empty strings'
    Assert-Accepted $settings { param($text) $text.Replace('"defaultMode": "default",', '"defaultMode": "default", "allow": [],') }
    Assert-Rejected $settings { param($text) $text.Replace('"WebFetch",', '"WebFetch", null,') } 'ask must be an array of non-empty strings'
    Assert-Rejected $settings { param($text) $text.Replace('"Read(./.env)",', '"Read(./.env)", {},') } 'deny must be an array of non-empty strings'
    Assert-Rejected $settings { param($text) $text.Replace('"permissions": {', '"hooks": {}, "permissions": {') } 'contains an unexpected setting: hooks'
    Assert-Rejected $settings { param($text) $text.Replace('"defaultMode": "default",', '"additionalDirectories": [".."], "defaultMode": "default",') } 'contains an unexpected permission setting: additionalDirectories'
    $copilotSettings = Join-Path $fixture 'templates\copilot\settings.json'
    Assert-Rejected $copilotSettings { param($text) $text.Replace('"chat.defaultConfiguration": {', '"chat.tools.terminal.autoApprove": true, "chat.defaultConfiguration": {') } 'contains an unexpected setting: chat.tools.terminal.autoApprove'
    Assert-Rejected $copilotSettings { param($text) $text.Replace('"approvals": "manual"', '"approvals": "MANUAL"') } 'default approvals must be manual'
    $copilotInstructions = Join-Path $fixture 'templates\copilot-instructions.md'
    Assert-Rejected $copilotInstructions { param($text) $text.Replace('AGENTS.md', 'MISSING.md') } 'Copilot instructions must reference shared AGENTS.md'

    $reviewer = Join-Path $fixture 'templates\agents\reviewer-agent.agent.md'
    Assert-Rejected $reviewer { param($text) $text.Replace('tools: [read, search]', 'tools: [read, search, edit]') } 'unexpectedly has direct edit or delegation access'
    Assert-Rejected $reviewer { param($text) $text.Replace('tools: [read, search]', 'tools: [read, search, agent]') } 'unexpectedly has direct edit or delegation access'
    Assert-Rejected $reviewer { param($text) $text.Replace('tools: [read, search]', 'tools: [read, search, execute]') } 'unexpectedly has command execution access'
    Assert-Rejected $reviewer { param($text) $text.Replace('tools: [read, search]', 'tools: [read, search, custom-tool]') } 'has an unapproved tool'
    Assert-Rejected $reviewer { param($text) $text.Replace('tools: [read, search]', 'tools: [search]') } 'is missing required tool: uem-review (read)'
    Assert-Rejected $reviewer { param($text) $text.Replace('tools: [read, search]', 'tools: [read, SEARCH]') } 'has an unapproved tool'
    $investigator = Join-Path $fixture 'templates\agents\root-cause-agent.agent.md'
    Assert-Rejected $investigator { param($text) $text.Replace('tools: [read, search, execute]', 'tools: [read, search, execute, edit]') } 'unexpectedly has direct edit or delegation access'
    $modInvestigator = Join-Path $fixture 'templates\agents\mod-compatibility-agent.agent.md'
    Assert-Rejected $modInvestigator { param($text) $text.Replace('tools: [read, search, web]', 'tools: [read, search, web, edit]') } 'unexpectedly has direct edit or delegation access'
    $claudeInvestigator = Join-Path $fixture 'templates\claude\agents\uem-tech-investigator.md'
    Assert-Rejected $claudeInvestigator { param($text) $text.Replace('tools: Read, Grep, Glob, WebSearch, WebFetch', 'tools: Read, Grep, Glob, WebSearch, WebFetch, Bash') } 'unexpectedly has command execution access'
    Assert-Rejected $claudeInvestigator { param($text) $text.Replace('tools: Read, Grep, Glob, WebSearch, WebFetch', 'tools: Read, Grep, Glob, WebSearch, WebFetch, Write') } 'unexpectedly has direct edit or delegation access'
    Assert-Rejected $claudeInvestigator { param($text) $text.Replace('tools: Read, Grep, Glob, WebSearch, WebFetch', 'tools: Read, Grep, Glob, WebSearch, WebFetch, NotebookEdit') } 'has an unapproved tool'

    $claudeAgent = Join-Path $fixture 'templates\claude\agents\uem-pm.md'
    $renamedAgent = Join-Path $fixture 'templates\claude\agents\wrong-name.md'
    try {
        Move-Item -LiteralPath $claudeAgent -Destination $renamedAgent
        $failure = $null
        try {
            & $validator | Out-Null
        } catch {
            $failure = $_.Exception.Message
        }
        if ($null -eq $failure -or -not $failure.Contains('Claude Agent name does not match its filename')) {
            throw 'Validator did not reject a mismatched Claude Agent filename.'
        }
        $negativeCount++
    } finally {
        if (Test-Path -LiteralPath $renamedAgent) {
            Move-Item -LiteralPath $renamedAgent -Destination $claudeAgent
        }
    }

    $rolePaths = @(
        'templates\agents\learning-coach-agent.agent.md',
        'templates\claude\agents\uem-learning-coach.md',
        'templates\skills\uem-learning-coach',
        'templates\claude\skills\uem-learning-coach'
    )
    $moved = @()
    try {
        for ($i = 0; $i -lt $rolePaths.Count; $i++) {
            $originalPath = Join-Path $fixture $rolePaths[$i]
            $holdingPath = Join-Path $fixture ("removed-role-$i")
            Move-Item -LiteralPath $originalPath -Destination $holdingPath
            $moved += @{ Original = $originalPath; Holding = $holdingPath }
        }
        $failure = $null
        try {
            & $validator | Out-Null
        } catch {
            $failure = $_.Exception.Message
        }
        if ($null -eq $failure -or -not $failure.Contains('Configured Agent roles')) {
            throw 'Validator did not reject a role removed from both hosts.'
        }
        $negativeCount++
    } finally {
        foreach ($item in $moved) {
            Move-Item -LiteralPath $item.Holding -Destination $item.Original
        }
    }

    & $validator | Out-Null
    Write-Output "Harness validator tests passed: baseline, $positiveCount positive cases, and $negativeCount negative cases."
} finally {
    if ($ownsFixture -and (Test-Path -LiteralPath $fixture)) {
        Remove-Item -LiteralPath $fixture -Recurse -Force
    }
}
