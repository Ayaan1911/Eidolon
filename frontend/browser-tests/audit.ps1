param([ValidateSet('320', '390', '768', '1280')][int[]]$Widths = @(320, 390, 768, 1280))
$ErrorActionPreference = 'Stop'
$frontendDir = Split-Path -Parent $PSScriptRoot
$auditDir = Join-Path $frontendDir ('.browser-audit/' + [guid]::NewGuid().ToString('N'))
$candidates = @($env:EIDOLON_TEST_BROWSER, 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe', 'C:\Program Files\Google\Chrome\Application\chrome.exe')
$browserPath = $candidates | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) } | Select-Object -First 1
if (-not $browserPath) { throw 'No Edge/Chrome executable found. Set EIDOLON_TEST_BROWSER to its path.' }

Push-Location $frontendDir
try {
    node browser-tests/audit.mjs $auditDir
    if ($LASTEXITCODE -ne 0) { throw 'Audit fixture build failed.' }
    node browser-tests/run.mjs $auditDir $browserPath @Widths
    if ($LASTEXITCODE -ne 0) { throw "Browser audit failed. Evidence: $auditDir" }
} finally {
    Pop-Location
}
