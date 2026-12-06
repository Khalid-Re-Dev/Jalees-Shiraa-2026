# Do not run until separately authorized. One local grant; no cloud activation.
param(
    [Parameter(Mandatory=$true)][ValidatePattern('^[A-Za-z0-9_]{32,80}$')][string]$ApprovalId,
    [Parameter(Mandatory=$true)][ValidateRange(1,10)][int]$MaxRequests,
    [Parameter(Mandatory=$true)][string]$ExpiresUtc
)
$ErrorActionPreference = 'Stop'
$names = @('GROQ_API_KEY','GROQ_MODEL','AI_PROVIDER','AI_LIVE','AI_LOCAL_ASSISTANT','AI_INTERNAL_TEST','AI_ADULT_SYNTHETIC_TEST','JALEES_LIVE_PREVIEW','JALEES_LIVE_PREVIEW_APPROVAL','JALEES_LIVE_PREVIEW_GRANT','JALEES_LIVE_PREVIEW_GRANT_DIR','JALEES_LIVE_PREVIEW_MAX_REQUESTS','JALEES_LIVE_PREVIEW_EXPIRES')
$previous = @{}
foreach ($name in $names) { $previous[$name] = [Environment]::GetEnvironmentVariable($name,'Process') }
try {
    $null = Get-Command node -ErrorAction Stop
    if ($env:CI -or $env:RENDER -or $env:RENDER_EXTERNAL_URL -or $env:NODE_ENV -in @('test','production') -or $env:NODE_TLS_REJECT_UNAUTHORIZED -eq '0') { throw 'Unsafe runtime environment' }
    if (-not (Test-Path (Join-Path $PSScriptRoot '../out/assistant/index.html'))) { throw 'Build the approved commit first.' }
    $deadline = [DateTimeOffset]::Parse($ExpiresUtc).ToUniversalTime()
    if ($deadline -le [DateTimeOffset]::UtcNow -or $deadline -gt [DateTimeOffset]::UtcNow.AddMinutes(30)) { throw 'Approval must expire within 30 minutes.' }
    Write-Host 'Adult authorized operator only. Fresh explicit approval and exact grant ID required; previous ten-call trial is exhausted.'
    Write-Host 'Recheck lawful access, model terms, Free plan, inference ZDR, remaining requests and at least 46080 daily tokens. No competing traffic or paid upgrade.'
    Write-Host 'No personal/learner data. No retry, no restart with a new grant, no deletion of approval markers. Do not expose the private loopback URL.'
    if ((Read-Host 'Type CONFIRM only after all checks and separate approval') -cne 'CONFIRM') { throw 'Live preview not authorized' }
    if (-not $env:GROQ_API_KEY) {
        $secure=Read-Host 'Existing Groq API key (private)' -AsSecureString
        try { $env:GROQ_API_KEY=([System.Net.NetworkCredential]::new('', $secure)).Password }
        finally { $secure.Dispose() }
    }
    $env:AI_PROVIDER='groq'
    $env:AI_LIVE='true'
    $env:AI_LOCAL_ASSISTANT='true'
    $env:AI_INTERNAL_TEST='true'
    $env:AI_ADULT_SYNTHETIC_TEST='true'
    $env:GROQ_MODEL='qwen/qwen3.8-27b'
    $env:JALEES_LIVE_PREVIEW='true'
    $env:JALEES_LIVE_PREVIEW_APPROVAL='adult-synthetic-approved'
    $env:JALEES_LIVE_PREVIEW_GRANT=$ApprovalId
    $env:JALEES_LIVE_PREVIEW_GRANT_DIR=Join-Path $HOME '.jalees-live-preview-grants'
    $env:JALEES_LIVE_PREVIEW_MAX_REQUESTS=[string]$MaxRequests
    $env:JALEES_LIVE_PREVIEW_EXPIRES=$deadline.ToString('o')
    & node --use-system-ca (Join-Path $PSScriptRoot '../server/ai/local-assistant.ts')
    if ($LASTEXITCODE -ne 0) { throw 'Protected live preview failed; stop and report the fixed failure marker. No retry.' }
}
finally {
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name,$previous[$name],'Process') }
    $previous.Clear()
}
