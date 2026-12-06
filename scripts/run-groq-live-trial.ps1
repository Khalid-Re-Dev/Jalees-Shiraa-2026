# Adult operator, existing Groq Free account only. No credentials written to disk.
$ErrorActionPreference = 'Stop'
$names = @('GROQ_API_KEY','GROQ_MODEL','AI_PROVIDER','AI_LIVE','AI_INTERNAL_TEST','AI_ADULT_SYNTHETIC_TEST','GROQ_TEMPERATURE','JALEES_GROQ_TRIAL_CONFIRMED')
$previous = @{}
foreach ($name in $names) { $previous[$name] = [Environment]::GetEnvironmentVariable($name,'Process') }
try {
    $null = Get-Command node -ErrorAction Stop
    if ($env:NODE_TLS_REJECT_UNAUTHORIZED -eq '0' -or $env:CI -or $env:NODE_ENV -in @('test','production')) { throw 'Unsafe trial environment' }
    & node --use-system-ca -e "fetch('https://api.groq.com/openai/v1/models',{redirect:'error',signal:AbortSignal.timeout(10000)}).then(async r=>{await r.body?.cancel();if(r.status!==401)throw Error();console.log('GROQ_NODE_HTTPS_PASS')}).catch(()=>{console.error('GROQ_NODE_HTTPS_FAILED');process.exitCode=1})"
    if ($LASTEXITCODE -ne 0) { throw 'Node HTTPS preflight failed before credentials' }
    Write-Host 'Only continue if you are an authorized adult, Groq access is lawful from your location, and applicable Groq/model terms allow this synthetic test.'
    Write-Host 'Recheck Free plan and Inference APIs ZDR, no paid upgrade, prior attempt in usage/logs if available, at least 9 remaining requests and 46080 daily tokens, and no competing account traffic. This recovery run is limited to 9 more attempts. If uncertain, do not continue.'
    Write-Host 'Use normal network access; do not bypass restrictions. No real learner information or approved-content claims.'
    if ((Read-Host 'Type CONFIRM only after checking all conditions') -cne 'CONFIRM') { throw 'Trial not authorized locally' }
    if (-not $env:GROQ_API_KEY) {
        $secure = Read-Host 'Existing Groq API key (private)' -AsSecureString
        try { $env:GROQ_API_KEY = ([System.Net.NetworkCredential]::new('', $secure)).Password }
        finally { $secure.Dispose() }
    }
    $env:GROQ_MODEL = 'qwen/qwen3.8-27b'
    $env:AI_PROVIDER = 'groq'
    $env:AI_LIVE = 'true'
    $env:AI_INTERNAL_TEST = 'true'
    $env:AI_ADULT_SYNTHETIC_TEST = 'true'
    $env:GROQ_TEMPERATURE = '0.2'
    $env:JALEES_GROQ_TRIAL_CONFIRMED = 'true'
    & node --use-system-ca (Join-Path $PSScriptRoot 'groq-live-trial.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Trial incomplete. Report only the fixed JSON report or failure marker; do not retry automatically.' }
}
finally {
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name,$previous[$name],'Process') }
    $previous.Clear()
}
