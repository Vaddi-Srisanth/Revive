[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$python = Join-Path $repo '.venv-revive\Scripts\python.exe'
if (!(Test-Path -LiteralPath $python)) {
    throw 'Prepare the native REVIVE environment using local_execution/setup_local.py first.'
}
Push-Location -LiteralPath $repo
try {
    & $python -m local_execution.run_demo
    exit $LASTEXITCODE
} finally {
    Pop-Location
}
