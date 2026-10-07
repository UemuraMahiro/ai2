param(
    [string]$KeyPath = "data\keys\audit_hmac.key"
)

$full = Resolve-Path -Path $KeyPath -ErrorAction Stop
Write-Host "Checking ACLs for $full"

try {
    $acl = Get-Acl -Path $full
    $acl.Access | ForEach-Object { Write-Host $_ }
} catch {
    Write-Warning "Could not read ACLs: $_"
    exit 2
}

Write-Host "Attempting to restrict access to Administrators and current user only"
try {
    $user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
    icacls $full /inheritance:r | Out-Null
    icacls $full /grant:r "Administrators:(R,W)" | Out-Null
    icacls $full /grant:r "$user:(R,W)" | Out-Null
    Write-Host "ACLs updated for $full"
} catch {
    Write-Warning "Failed to modify ACLs: $_"
    exit 3
}
