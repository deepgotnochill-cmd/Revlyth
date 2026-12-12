[CmdletBinding()]
param([switch]$LocalDocker, [switch]$CheckOnly)

$ErrorActionPreference = "Stop"
function Invoke-CheckedNative {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Program $($Arguments -join ' ') failed with exit code $LASTEXITCODE"
    }
}
function Wait-Revlyth {
    param([string]$Url, [string]$Expected)
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        try {
            $response = Invoke-WebRequest -UseBasicParsing -Uri $Url -TimeoutSec 4
            if ($response.StatusCode -eq 200 -and $response.Content -match $Expected) { return }
        } catch { Write-Verbose $_.Exception.Message }
        Start-Sleep -Seconds 2
    }
    throw "Failed readiness check at $Url"
}

Push-Location $PSScriptRoot
$oldBase = $env:REVLYTH_BASE_PATH
$oldApi = $env:NEXT_PUBLIC_API_URL
try {
    $version = Invoke-CheckedNative node @('-p','process.versions.node')
    if ([version]$version -lt [version]'22.14.0') { throw 'Install Node.js 22.14 or later.' }
    if (!$CheckOnly) {
        $branch = Invoke-CheckedNative git @('branch','--show-current')
        if ($branch -ne 'main') { throw 'Run this from main.' }
        $remote = Invoke-CheckedNative git @('remote','get-url','--push','origin')
        if ($remote -notmatch '^(https://github\.com/|git@github\.com:)deepgotnochill-cmd/Revlyth(\.git)?/?$') {
            throw 'Expected the Revlyth GitHub origin.'
        }
        Invoke-CheckedNative git @('diff','--cached','--quiet')
    }
    $env:REVLYTH_BASE_PATH = '/Revlyth'
    $env:NEXT_PUBLIC_API_URL = ''
    Invoke-CheckedNative npm.cmd @('ci')
    Invoke-CheckedNative npm.cmd @('run','assets')
    Invoke-CheckedNative npm.cmd @('run','typecheck')
    Invoke-CheckedNative npm.cmd @('test')
    Invoke-CheckedNative npm.cmd @('run','build')
    # npm run build also verifies the complete out/ asset graph.
    if ($LocalDocker) {
        Invoke-CheckedNative docker @('compose','up','--build','-d')
        Wait-Revlyth 'http://localhost:3000/' 'id="revlyth"'
        Wait-Revlyth 'http://localhost:3000/api/health' 'ok|healthy|true'
    }
    if (!$CheckOnly) {
        Invoke-CheckedNative git @('add','-u','--','.')
        Invoke-CheckedNative git @('add','--','deploy.ps1','scripts/verify-export.mjs','package-lock.json','public/type.css')
        $pending = Invoke-CheckedNative git @('diff','--cached','--name-only')
        if ($pending) {
            Invoke-CheckedNative git @('commit','-m','feat: unify Revlyth exports and redesign the repository workspace')
        }
        Invoke-CheckedNative git @('push','origin','main')
    }
} finally {
    $env:REVLYTH_BASE_PATH = $oldBase
    $env:NEXT_PUBLIC_API_URL = $oldApi
    Pop-Location
}
