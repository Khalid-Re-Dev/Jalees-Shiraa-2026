# Existing isolated synthetic accounts only. No secrets written to disk.
$ErrorActionPreference = 'Stop'
$names = @('JALEES_LIVE_ACCESS_CODE','JALEES_LIVE_PASSWORD_A','JALEES_LIVE_PASSWORD_B')
$previous = @{}
foreach ($name in $names) { $previous[$name] = [Environment]::GetEnvironmentVariable($name,'Process') }
function Read-Private([string]$name,[string]$prompt) {
    $secure = Read-Host $prompt -AsSecureString
    try { [Environment]::SetEnvironmentVariable($name,([System.Net.NetworkCredential]::new('', $secure)).Password,'Process') }
    finally { $secure.Dispose() }
}
try {
    $null = Get-Command node -ErrorAction Stop
    Read-Private 'JALEES_LIVE_ACCESS_CODE' 'New staging access code (64 hex characters)'
    Read-Private 'JALEES_LIVE_PASSWORD_A' 'Synthetic account A password'
    Read-Private 'JALEES_LIVE_PASSWORD_B' 'Synthetic account B password'
    & node (Join-Path $PSScriptRoot 'verify-staging-live.mjs') --accounts
    if ($LASTEXITCODE -ne 0) { throw 'Live staging acceptance incomplete. Report fixed phase and code only.' }
}
finally {
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name,$previous[$name],'Process') }
    $previous.Clear()
}
