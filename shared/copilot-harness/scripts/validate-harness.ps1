$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot

function Get-Frontmatter {
    param([string]$Path)

    $content = [System.IO.File]::ReadAllText($Path)
    $match = [regex]::Match($content, '(?s)\A---\r?\n(.*?)\r?\n---(?:\r?\n|\z)')
    if (-not $match.Success) {
        throw "YAML frontmatter is missing or malformed: $Path"
    }
    return $match.Groups[1].Value
}

function Get-FrontmatterValue {
    param([string]$Frontmatter, [string]$Key, [string]$Path)

    $pattern = '(?m)^' + [regex]::Escape($Key) + ':[ \t]*(?:"(?<quoted>[^"\r\n]*)"|(?<plain>[^\r\n#]*?))[ \t]*(?:#[^\r\n]*)?\r?$'
    $matches = [regex]::Matches($Frontmatter, $pattern)
    if ($matches.Count -ne 1) {
        throw "Required frontmatter field '$Key' is missing or duplicated: $Path"
    }
    $match = $matches[0]
    if ($match.Groups['quoted'].Success) {
        $value = $match.Groups['quoted'].Value.Trim()
    } else {
        $value = $match.Groups['plain'].Value.Trim()
    }
    if ([string]::IsNullOrWhiteSpace($value)) {
        throw "Required frontmatter field '$Key' is empty: $Path"
    }
    return $value
}

function Get-AgentNames {
    param([string]$Directory, [string]$Pattern)

    $names = @()
    foreach ($file in Get-ChildItem $Directory -Filter $Pattern -File) {
        $frontmatter = Get-Frontmatter $file.FullName
        $name = Get-FrontmatterValue $frontmatter 'name' $file.FullName
        $null = Get-FrontmatterValue $frontmatter 'description' $file.FullName
        $null = Get-FrontmatterValue $frontmatter 'tools' $file.FullName
        $names += $name
    }
    if ($names.Count -eq 0) {
        throw "Agent directory is empty: $Directory"
    }
    return ,$names
}

function Get-AgentTools {
    param([string]$Directory, [string]$Pattern)

    $toolsByName = @{}
    foreach ($file in Get-ChildItem $Directory -Filter $Pattern -File) {
        $frontmatter = Get-Frontmatter $file.FullName
        $name = Get-FrontmatterValue $frontmatter 'name' $file.FullName
        $toolsValue = Get-FrontmatterValue $frontmatter 'tools' $file.FullName
        if ($toolsValue -match '[\[\]]' -and $toolsValue -notmatch '^\[[^\[\]]+\]$') {
            throw "Agent tools contain invalid entries: $($file.FullName)"
        }
        $rawTools = @($toolsValue.Trim('[', ']') -split ',' | ForEach-Object { $_.Trim() })
        if ($rawTools.Count -eq 0 -or @($rawTools | Where-Object { [string]::IsNullOrWhiteSpace($_) }).Count -gt 0) {
            throw "Agent tools contain empty or duplicate entries: $($file.FullName)"
        }
        foreach ($tool in $rawTools) {
            if ($tool -cnotmatch '^(?:[A-Za-z][A-Za-z0-9-]*|''[A-Za-z][A-Za-z0-9-]*''|"[A-Za-z][A-Za-z0-9-]*")$') {
                throw "Agent tools contain invalid entries: $($file.FullName)"
            }
        }
        $tools = @($rawTools | ForEach-Object { $_.Trim("'`"") })
        if (@($tools | Sort-Object -Unique).Count -ne $tools.Count) {
            throw "Agent tools contain empty or duplicate entries: $($file.FullName)"
        }
        $toolsByName[$name] = $tools
    }
    return $toolsByName
}

function Get-SkillNames {
    param([string]$Directory, [bool]$Claude, [string[]]$AgentNames)

    $names = @()
    foreach ($folder in Get-ChildItem $Directory -Directory) {
        $path = Join-Path $folder.FullName 'SKILL.md'
        if (-not (Test-Path $path -PathType Leaf)) {
            throw "Skill file is missing: $path"
        }
        $frontmatter = Get-Frontmatter $path
        $name = Get-FrontmatterValue $frontmatter 'name' $path
        $null = Get-FrontmatterValue $frontmatter 'description' $path
        if ($name -cne $folder.Name) {
            throw "Skill name does not match its directory: $path"
        }
        if ($frontmatter -match '(?m)^user-invocable:') {
            $userInvocable = Get-FrontmatterValue $frontmatter 'user-invocable' $path
            if ($userInvocable -cne 'true' -or $frontmatter -cnotmatch '(?m)^user-invocable:[ \t]*true[ \t]*(?:#[^\r\n]*)?\r?$') {
                throw "Skill must be user-invocable: $path"
            }
        }
        $explicitInvocation = Get-FrontmatterValue $frontmatter 'disable-model-invocation' $path
        if ($explicitInvocation -cne 'true' -or $frontmatter -cnotmatch '(?m)^disable-model-invocation:[ \t]*true[ \t]*(?:#[^\r\n]*)?\r?$') {
            throw "Skill must require explicit invocation: $path"
        }
        if ($Claude) {
            $agent = Get-FrontmatterValue $frontmatter 'agent' $path
            if ($agent -cne $name -or $AgentNames -cnotcontains $agent) {
                throw "Claude Skill target does not match an Agent: $path"
            }
            if ((Get-FrontmatterValue $frontmatter 'context' $path) -cne 'fork') {
                throw "Claude Skill must run in a forked Agent context: $path"
            }
        }
        $names += $name
    }
    return ,$names
}

function Assert-SameNames {
    param([string[]]$Expected, [string[]]$Actual, [string]$Label)

    $expectedSorted = @($Expected | Sort-Object -Unique)
    $actualSorted = @($Actual | Sort-Object -Unique)
    if (($expectedSorted -join '|') -cne ($actualSorted -join '|') -or
        $Expected.Count -ne $expectedSorted.Count -or
        $Actual.Count -ne $actualSorted.Count) {
        throw "Names are missing, duplicated, or mismatched: $Label"
    }
}

function Assert-ContainsText {
    param([string]$Path, [string[]]$RequiredText, [string]$Label)

    $content = [System.IO.File]::ReadAllText($Path)
    foreach ($text in $RequiredText) {
        if ($content -notmatch $text) {
            throw "Required policy text is missing from $Label ($Path): $text"
        }
    }
}

$copilotAgents = Get-AgentNames (Join-Path $root 'templates\agents') '*.agent.md'
$claudeAgents = Get-AgentNames (Join-Path $root 'templates\claude\agents') '*.md'
$copilotTools = Get-AgentTools (Join-Path $root 'templates\agents') '*.agent.md'
$claudeTools = Get-AgentTools (Join-Path $root 'templates\claude\agents') '*.md'
$copilotSkills = Get-SkillNames (Join-Path $root 'templates\skills') $false @()
$claudeSkills = Get-SkillNames (Join-Path $root 'templates\claude\skills') $true $claudeAgents

Assert-SameNames $copilotAgents $claudeAgents 'Copilot and Claude Code Agents'
Assert-SameNames $copilotAgents $copilotSkills 'Copilot Agent and Skill names'
Assert-SameNames $copilotSkills $claudeSkills 'Copilot and Claude Code Skills'

$editableRoles = @('uem-pm', 'uem-requirements', 'uem-designer', 'uem-implementer', 'uem-test-create', 'uem-release-preparer', 'uem-game-design')
$nonEditingRoles = @('uem-review', 'uem-test-review', 'uem-test-run', 'uem-root-cause', 'uem-playtest-analyst', 'uem-learning-coach', 'uem-security-privacy-review', 'uem-legal-research', 'uem-legal-cross-check', 'uem-tech-investigator', 'uem-mod-compatibility')
$webRoles = @('uem-security-privacy-review', 'uem-legal-research', 'uem-legal-cross-check', 'uem-tech-investigator', 'uem-mod-compatibility')
$commandRoles = @('uem-test-review', 'uem-test-run', 'uem-root-cause')
Assert-SameNames ($editableRoles + $nonEditingRoles) $copilotAgents 'Configured Agent roles'
foreach ($role in $copilotAgents) {
    $requiredCopilot = @('read')
    $requiredClaude = @('Read')
    if ($editableRoles -ccontains $role) {
        $requiredCopilot += 'edit'
        $requiredClaude += @('Edit', 'Write')
    }
    if ($role -ceq 'uem-test-run') {
        $requiredCopilot += 'execute'
        $requiredClaude += 'Bash'
    }
    if ($role -ceq 'uem-pm') {
        $requiredCopilot += 'agent'
        $requiredClaude += 'Agent'
    }
    foreach ($tool in $requiredCopilot) {
        if ($copilotTools[$role] -cnotcontains $tool) {
            throw "Copilot Agent is missing required tool: $role ($tool)"
        }
    }
    foreach ($tool in $requiredClaude) {
        if ($claudeTools[$role] -cnotcontains $tool) {
            throw "Claude Code Agent is missing required tool: $role ($tool)"
        }
    }
}

$modelSelectableRoles = @('uem-security-privacy-review', 'uem-legal-research', 'uem-legal-cross-check')
foreach ($file in Get-ChildItem (Join-Path $root 'templates\agents') -Filter '*.agent.md' -File) {
    $frontmatter = Get-Frontmatter $file.FullName
    $name = Get-FrontmatterValue $frontmatter 'name' $file.FullName
    $userInvocable = Get-FrontmatterValue $frontmatter 'user-invocable' $file.FullName
    if ($userInvocable -cne 'true' -or $frontmatter -cnotmatch '(?m)^user-invocable:[ \t]*true[ \t]*(?:#[^\r\n]*)?\r?$') {
        throw "Copilot Agent must be user-invocable: $($file.FullName)"
    }
    if ($frontmatter -notmatch '(?m)^tools:[ \t]*\[[^\[\]\r\n]+\][ \t]*(?:#[^\r\n]*)?\r?$') {
        throw "Copilot Agent tools must be a non-empty inline list: $($file.FullName)"
    }
    if ($modelSelectableRoles -contains $name -and $frontmatter -match '(?m)^model\s*:') {
        throw "Copilot model-selectable Agent must not pin a model: $($file.FullName)"
    }
}
foreach ($file in Get-ChildItem (Join-Path $root 'templates\claude\agents') -Filter '*.md' -File) {
    $frontmatter = Get-Frontmatter $file.FullName
    $name = Get-FrontmatterValue $frontmatter 'name' $file.FullName
    if ($file.BaseName -cne $name) {
        throw "Claude Agent name does not match its filename: $($file.FullName)"
    }
    if ($modelSelectableRoles -contains $name -and
        (Get-FrontmatterValue $frontmatter 'model' $file.FullName) -cne 'inherit') {
        throw "Claude Code model-selectable Agent must inherit the selected model: $($file.FullName)"
    }
}

$readme = [System.IO.File]::ReadAllText((Join-Path $root 'README.md'))
$commands = @([regex]::Matches($readme, '\| `/([^`]+)` \|') | ForEach-Object { $_.Groups[1].Value })
Assert-SameNames $copilotSkills $commands 'README commands and Skills'
if (@($commands | Where-Object { $_ -cnotmatch '^uem-[a-z0-9]+(?:-[a-z0-9]+)*$' }).Count -gt 0) {
    throw 'README commands must use the uem- prefix.'
}

foreach ($file in Get-ChildItem $root -Recurse -Filter '*.md' -File) {
    $content = [System.IO.File]::ReadAllText($file.FullName)
    if ($content -match '/db-[A-Za-z0-9-]+') {
        throw "Legacy command prefix found: $($file.FullName)"
    }
    foreach ($link in [regex]::Matches($content, '\[[^\]]+\]\((?<target>[^)]+)\)')) {
        $target = $link.Groups['target'].Value.Trim()
        if ($target -match '^(https?:|mailto:|vscode:|#)') {
            continue
        }
        $localPath = [uri]::UnescapeDataString(($target -split '[?#]', 2)[0])
        if ($localPath.Length -eq 0) {
            continue
        }
        $resolvedPath = Join-Path (Split-Path -Parent $file.FullName) ($localPath.Replace('/', '\'))
        if (-not (Test-Path $resolvedPath)) {
            throw "Markdown link target does not exist: $($file.FullName) -> $target"
        }
    }
}

foreach ($role in $nonEditingRoles) {
    if ($copilotTools[$role] -contains 'edit' -or $copilotTools[$role] -contains 'agent') {
        throw "Copilot Agent unexpectedly has direct edit or delegation access: $role"
    }
    if ($claudeTools[$role] -contains 'Edit' -or $claudeTools[$role] -contains 'Write' -or $claudeTools[$role] -contains 'Agent') {
        throw "Claude Code Agent unexpectedly has direct edit or delegation access: $role"
    }
}
foreach ($role in $nonEditingRoles | Where-Object { $commandRoles -notcontains $_ }) {
    if ($copilotTools[$role] -contains 'execute' -or $claudeTools[$role] -contains 'Bash') {
        throw "Read-only Agent unexpectedly has command execution access: $role"
    }
}
foreach ($role in $nonEditingRoles) {
    $copilotAllowed = @('read', 'search')
    $claudeAllowed = @('Read', 'Grep', 'Glob')
    if ($webRoles -contains $role) {
        $copilotAllowed += 'web'
        $claudeAllowed += @('WebSearch', 'WebFetch')
    }
    if ($commandRoles -contains $role) {
        $copilotAllowed += 'execute'
        $claudeAllowed += 'Bash'
    }
    foreach ($tool in $copilotTools[$role]) {
        if ($copilotAllowed -cnotcontains $tool) {
            throw "Copilot Agent has an unapproved tool: $role ($tool)"
        }
    }
    foreach ($tool in $claudeTools[$role]) {
        if ($claudeAllowed -cnotcontains $tool) {
            throw "Claude Code Agent has an unapproved tool: $role ($tool)"
        }
    }
}

$allCommandRoles = $commandRoles + @('uem-implementer', 'uem-release-preparer')
$allWebRoles = $webRoles + @('uem-requirements', 'uem-release-preparer')
foreach ($role in $copilotAgents) {
    $expectedCopilot = @('read', 'search')
    $expectedClaude = @('Read', 'Grep', 'Glob')
    if ($editableRoles -ccontains $role) {
        $expectedCopilot += 'edit'
        $expectedClaude += @('Edit', 'Write')
    }
    if ($allCommandRoles -ccontains $role) {
        $expectedCopilot += 'execute'
        $expectedClaude += 'Bash'
    }
    if ($allWebRoles -ccontains $role) {
        $expectedCopilot += 'web'
        $expectedClaude += @('WebSearch', 'WebFetch')
    }
    if ($role -ceq 'uem-pm') {
        $expectedCopilot += 'agent'
        $expectedClaude += 'Agent'
    }
    foreach ($hostName in @('Copilot', 'Claude Code')) {
        if ($hostName -ceq 'Copilot') {
            $actualTools = $copilotTools[$role]
            $expectedTools = $expectedCopilot
        } else {
            $actualTools = $claudeTools[$role]
            $expectedTools = $expectedClaude
        }
        foreach ($tool in $expectedTools) {
            if ($actualTools -cnotcontains $tool) {
                throw "$hostName Agent is missing required tool: $role ($tool)"
            }
        }
        foreach ($tool in $actualTools) {
            if ($expectedTools -cnotcontains $tool) {
                throw "$hostName Agent has an unapproved tool: $role ($tool)"
            }
        }
    }
}

$copilotSettings = Get-Content -Encoding UTF8 (Join-Path $root 'templates\copilot\settings.json') -Raw | ConvertFrom-Json
foreach ($key in $copilotSettings.PSObject.Properties.Name) {
    if (@('chat.defaultConfiguration') -cnotcontains $key) {
        throw "Copilot template contains an unexpected setting: $key"
    }
}
foreach ($key in $copilotSettings.'chat.defaultConfiguration'.PSObject.Properties.Name) {
    if (@('approvals') -cnotcontains $key) {
        throw "Copilot template contains an unexpected default configuration: $key"
    }
}
if ($copilotSettings.'chat.defaultConfiguration'.approvals -cne 'manual') {
    throw 'Copilot default approvals must be manual.'
}

$claudeSettings = Get-Content -Encoding UTF8 (Join-Path $root 'templates\claude\settings.json') -Raw | ConvertFrom-Json
foreach ($key in $claudeSettings.PSObject.Properties.Name) {
    if (@('$schema', 'permissions') -cnotcontains $key) {
        throw "Claude Code template contains an unexpected setting: $key"
    }
}
foreach ($key in $claudeSettings.permissions.PSObject.Properties.Name) {
    if (@('defaultMode', 'allow', 'ask', 'deny') -cnotcontains $key) {
        throw "Claude Code template contains an unexpected permission setting: $key"
    }
}
if ($claudeSettings.permissions.defaultMode -cne 'default') {
    throw 'Claude Code default permission mode must be default.'
}
foreach ($key in @('allow', 'ask', 'deny')) {
    $property = $claudeSettings.permissions.PSObject.Properties[$key]
    if ($null -eq $property -and $key -ceq 'allow') {
        continue
    }
    if ($null -eq $property -or $property.Value -isnot [array]) {
        throw "Claude Code $key must be an array of non-empty strings."
    }
    foreach ($rule in $property.Value) {
        if ($rule -isnot [string] -or [string]::IsNullOrWhiteSpace($rule)) {
            throw "Claude Code $key must be an array of non-empty strings."
        }
    }
}
if ($null -ne $claudeSettings.permissions.allow -and $claudeSettings.permissions.allow.Count -gt 0) {
    throw 'Claude Code template must not contain automatic allow rules.'
}
foreach ($tool in @('Agent', 'Bash', 'Edit', 'WebFetch', 'WebSearch', 'Write')) {
    if ($claudeSettings.permissions.ask -cnotcontains $tool) {
        throw "Claude Code must ask before tool calls: $tool"
    }
}
foreach ($tool in @('Read', 'Edit', 'Write')) {
    foreach ($path in @('./.env', './.env.*', './secrets/**')) {
        $rule = "$tool($path)"
        if ($claudeSettings.permissions.deny -cnotcontains $rule) {
            throw "Claude Code is missing a template deny rule: $rule"
        }
    }
}

$copilotInstructions = [System.IO.File]::ReadAllText((Join-Path $root 'templates\copilot-instructions.md'))
if ($copilotInstructions -cnotmatch 'AGENTS\.md') {
    throw 'Copilot instructions must reference shared AGENTS.md.'
}
$claudeInstructions = [System.IO.File]::ReadAllText((Join-Path $root 'templates\claude\CLAUDE.md'))
if ($claudeInstructions.Trim() -ne '@AGENTS.md') {
    throw 'Claude Code CLAUDE.md must import the shared AGENTS.md.'
}

$sharedInstructionsPath = Join-Path $root 'templates\AGENTS.md'
Assert-ContainsText $sharedInstructionsPath @(
    '\u5909\u66f4\u5bfe\u8c61\u3068\u95a2\u9023\u8cc7\u6599\u306e\u5bfe\u5fdc\u8868',
    '\u8981\u4ef6\u62c5\u5f53\u304c\u8981\u4ef6\u30fb\u53d7\u5165\u6761\u4ef6\u3092\u6574\u7406',
    '\u672a\u66f4\u65b0\uff08\u7406\u7531\u30fb\u6b21\u62c5\u5f53\u30fb\u5fc5\u8981\u306a\u5224\u65ad\uff09',
    '\u958b\u767a\u5185\u5bb9\u3092AI\u306e\u5b66\u7fd2\u306b\u4f7f\u308f\u305b\u306a\u3044',
    '\u30b9\u30af\u30ec\u30a4\u30d4\u30f3\u30b0\u53ef\u5426'
) 'Shared instructions'

$projectProfilePath = Join-Path $root 'templates\project-profile.md'
Assert-ContainsText $projectProfilePath @(
    '\u30e2\u30c7\u30eb\u30ab\u30bf\u30ed\u30b0',
    'AI\u30b5\u30fc\u30d3\u30b9\u306e\u5b66\u7fd2\u5229\u7528',
    '\u5916\u90e8\u60c5\u5831\u306e\u53d6\u5f97',
    '\u5bfe\u8c61\u9818\u57df\u30fb\u5909\u66f4\u7a2e\u5225',
    '\u6574\u7406\u4e8b\u9805\u306e\u8a18\u9332\u5148'
) 'Project profile'

$modelGuidePath = Join-Path $root 'docs\model-selection.md'
Assert-ContainsText $modelGuidePath @(
    '\u6700\u7d42\u78ba\u8a8d\u65e5:',
    '\u5f37\u307f\u30fb\u5411\u304f\u7528\u9014',
    '\u6ce8\u610f\u70b9\u30fb\u5f31\u307f',
    'Copilot',
    '\u30b9\u30af\u30ec\u30a4\u30d4\u30f3\u30b0',
    '\u958b\u767a\u8cc7\u6599\u3092\u30e2\u30c7\u30eb\u5b66\u7fd2\u306b\u4f7f\u308f\u305b\u306a\u3044'
) 'Model selection guide'
$modelGuideContent = [System.IO.File]::ReadAllText($modelGuidePath)
foreach ($role in $copilotSkills) {
    $roleMarker = [string]::Concat('`', $role, '`')
    if (-not $modelGuideContent.Contains($roleMarker)) {
        throw "Model recommendation is missing for Agent: $role"
    }
}

$pmDefinitionPaths = @(
    (Join-Path $root 'templates\agents\pm-agent.agent.md'),
    (Join-Path $root 'templates\claude\agents\uem-pm.md'),
    (Join-Path $root 'templates\skills\uem-pm\SKILL.md'),
    (Join-Path $root 'templates\claude\skills\uem-pm\SKILL.md')
)
foreach ($path in $pmDefinitionPaths) {
    Assert-ContainsText $path @(
        '\u30e2\u30c7\u30eb\u30ab\u30bf\u30ed\u30b0',
        '\u8cbb\u7528\u76ee\u5b89',
        '\u5b9f\u884c\u30e2\u30c7\u30eb'
    ) 'PM model guidance'
}

Write-Output ("Harness validation passed: {0} Agents and Skills per host; configured names, tool lists, settings, and selected policy text checked. Runtime permissions and policy compliance were not tested." -f $copilotAgents.Count)
