# Offline protected delivery rehearsal: no inference, no paid service, no deploy.
$ErrorActionPreference = 'Stop'
$names = @('AI_LOCAL_ASSISTANT','AI_INTERNAL_TEST','AI_ADULT_SYNTHETIC_TEST','AI_LOCAL_DELIVERY_PREVIEW','AI_LOCAL_DYNAMIC_MOCK','AI_PROVIDER','AI_LIVE')
$previous = @{}
foreach ($name in $names) { $previous[$name] = [Environment]::GetEnvironmentVariable($name,'Process') }
try {
    $null = Get-Command node -ErrorAction Stop
    if ($env:CI -or $env:NODE_ENV -in @('test','production') -or $env:GROQ_API_KEY -or $env:GROQ_MODEL) { throw 'Use a clean local PowerShell session without provider credentials or production/CI flags.' }
    if (-not (Test-Path (Join-Path $PSScriptRoot '../out/assistant/index.html'))) { throw 'Run pnpm build successfully first.' }
    $env:AI_LOCAL_ASSISTANT='true'
    $env:AI_INTERNAL_TEST='true'
    $env:AI_ADULT_SYNTHETIC_TEST='true'
    $env:AI_LOCAL_DELIVERY_PREVIEW='true'
    $env:AI_LOCAL_DYNAMIC_MOCK='false'
    $env:AI_PROVIDER='mock'
    $env:AI_LIVE='false'
    Write-Host 'Adult synthetic rehearsal only. All answers and assessment verdicts are scripted. No external AI.'
    Write-Host 'Use the printed one-time URL privately; stop with Ctrl+C. Start a new rehearsal before a full guided journey.'
    if ((Read-Host 'Type CONFIRM to start the local offline rehearsal') -cne 'CONFIRM') { throw 'Rehearsal cancelled' }
    & node (Join-Path $PSScriptRoot '../server/ai/local-assistant.ts')
    if ($LASTEXITCODE -ne 0) { throw 'Rehearsal failed to start; inspect the fixed failure marker.' }
}
finally {
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name,$previous[$name],'Process') }
    $previous.Clear()
}
