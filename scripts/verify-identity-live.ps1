# Manual AI-06B smoke test; use only the isolated synthetic development project.
# Run in a dedicated PowerShell process. No credentials are written to disk.
$ErrorActionPreference = 'Stop'
$names = @('JALEES_IDENTITY_MODE','JALEES_DEPLOYMENT_MODE','AI_PROVIDER','AI_LIVE','AI_ADULT_SYNTHETIC_TEST','JALEES_SUPABASE_URL','JALEES_SUPABASE_PUBLISHABLE_KEY','JALEES_TEST_SUBJECTS','JALEES_TEST_EMAIL_A','JALEES_TEST_PASSWORD_A','JALEES_TEST_SUBJECT_A','JALEES_TEST_EMAIL_B','JALEES_TEST_PASSWORD_B','JALEES_TEST_SUBJECT_B')
$previous = @{}
foreach ($name in $names) {
    $previous[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}
function Set-TestValue([string]$Name, [string]$Value) {
    [Environment]::SetEnvironmentVariable($Name, $Value, 'Process')
}
function Read-PrivateValue([string]$Prompt) {
    $secure = Read-Host $Prompt -AsSecureString
    try { return ([System.Net.NetworkCredential]::new('', $secure)).Password }
    finally { $secure.Dispose() }
}
try {
    $null = Get-Command node -ErrorAction Stop
    $origin = Read-Host 'Isolated development Supabase project URL (https://...supabase.co)'
    if ($origin -notmatch '^https://[a-z0-9]{20}\.supabase\.co$') { throw 'Invalid development project URL' }
    $approval = Read-Host 'Confirm this is the isolated FREE development project and both users are synthetic (type YES)'
    if ($approval -cne 'YES') { throw 'Synthetic test not confirmed' }
    Set-TestValue 'JALEES_IDENTITY_MODE' 'supabase-test'
    Set-TestValue 'JALEES_DEPLOYMENT_MODE' 'staging'
    Set-TestValue 'AI_PROVIDER' 'mock'
    Set-TestValue 'AI_LIVE' 'false'
    Set-TestValue 'AI_ADULT_SYNTHETIC_TEST' 'true'
    Set-TestValue 'JALEES_SUPABASE_URL' $origin
    $key = Read-PrivateValue 'Supabase publishable key (NOT secret or service_role)'
    if ($key -notmatch '^sb_publishable_[A-Za-z0-9_-]{20,200}$') { throw 'Modern publishable key required' }
    Set-TestValue 'JALEES_SUPABASE_PUBLISHABLE_KEY' $key
    $key = $null
    $subjects = @()
    foreach ($suffix in @('A','B')) {
        $email = Read-Host "Synthetic account $suffix email"
        $subject = Read-Host "Synthetic account $suffix User UID"
        if ($subject -notmatch '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') { throw 'Invalid user UID' }
        $subject = $subject.ToLowerInvariant()
        $subjects += $subject
        Set-TestValue "JALEES_TEST_EMAIL_$suffix" $email
        Set-TestValue "JALEES_TEST_SUBJECT_$suffix" $subject
        $password = Read-PrivateValue "Synthetic account $suffix password"
        Set-TestValue "JALEES_TEST_PASSWORD_$suffix" $password
        $password = $null
    }
    if ($subjects[0] -eq $subjects[1]) { throw 'Two distinct accounts required' }
    Set-TestValue 'JALEES_TEST_SUBJECTS' ($subjects -join ',')
    & node (Join-Path $PSScriptRoot 'verify-identity-live.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Live Auth smoke did not pass; inspect Auth logs privately' }
}
finally {
    foreach ($name in $names) {
        [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process')
    }
    $key = $null
    $password = $null
    $previous.Clear()
}
