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
    if ($env:NODE_TLS_REJECT_UNAUTHORIZED -eq '0') { throw 'TLS verification must be enabled' }
    # Use the operating system trust store in addition to Node bundled roots.
    # No disabling certificate validation; same exact HTTPS origin.
    & node --use-system-ca (Join-Path $PSScriptRoot 'verify-staging-live.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'HTTPS preflight failed before asking for any credentials. Report fixed phase and code only.' }
    Read-Private 'JALEES_LIVE_ACCESS_CODE' 'Render JALEES_STAGING_ACCESS_SECRET (64 lowercase hexadecimal characters; NOT PostgreSQL password)'
    if ($env:JALEES_LIVE_ACCESS_CODE -cnotmatch '^[a-f0-9]{64}$') { throw 'ACCESS_CODE_FORMAT_INVALID: expected 64 lowercase hexadecimal characters. Copy the exact value privately from Render.' }
    Read-Private 'JALEES_LIVE_PASSWORD_A' 'Synthetic account A password'
    Read-Private 'JALEES_LIVE_PASSWORD_B' 'Synthetic account B password'
    & node --use-system-ca (Join-Path $PSScriptRoot 'verify-staging-live.mjs') --accounts-only
    if ($LASTEXITCODE -ne 0) { throw 'Live staging acceptance incomplete. Report fixed phase and code only.' }
}
finally {
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name,$previous[$name],'Process') }
    $previous.Clear()
}
