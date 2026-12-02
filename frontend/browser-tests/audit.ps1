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
    $reports = @()
    foreach ($width in $Widths) {
        $stdout = Join-Path $auditDir "$width-stdout.txt"
        $stderr = Join-Path $auditDir "$width-stderr.txt"
        $page = Join-Path $auditDir "audit-$width.html"
        $browserArgs = @('--headless=new', '--disable-gpu', '--disable-background-networking', '--disable-component-update', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--no-first-run', '--no-default-browser-check',
            ('--user-data-dir="' + (Join-Path $auditDir "profile-$width") + '"'), '--window-size=1400,1100', '--timeout=20000', '--virtual-time-budget=16000', '--dump-dom', ([uri]$page).AbsoluteUri)
        $browserProcess = Start-Process -FilePath $browserPath -ArgumentList $browserArgs -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
        if (-not $browserProcess.WaitForExit(25000)) { $browserProcess.Kill(); throw "Browser timeout at $width px. Evidence: $auditDir" }
        if ($browserProcess.ExitCode -ne 0) { throw "Browser failed at $width px. Evidence: $auditDir" }
        $html = Get-Content -LiteralPath $stdout -Raw -Encoding utf8
        $match = [regex]::Match($html, '<pre id="eidolon-audit-results">([\s\S]*?)</pre>')
        if (-not $match.Success -or $match.Groups[1].Value -eq 'Pending') { throw "No audit result at $width px. Evidence: $auditDir" }
        $report = [System.Net.WebUtility]::HtmlDecode($match.Groups[1].Value) | ConvertFrom-Json
        if (-not $report.complete) { throw "Incomplete audit at $width px. Evidence: $auditDir" }
        $reports += $report
        foreach ($result in $report.results) {
            $outcome = if ($result.pass) { 'PASS' } else { 'FAIL' }
            Write-Output "$outcome $width px $($result.name) $($result.error)"
        }
    }
    $reports | Select-Object width, results, requests | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath (Join-Path $auditDir 'results.json') -Encoding utf8
    $fixture = $reports | Where-Object { $_.report } | Select-Object -First 1
    if (-not $fixture) { throw 'No printable fixture report was produced.' }
    $fixturePath = Join-Path $auditDir 'fixture-report.html'
    $fixture.report | Set-Content -LiteralPath $fixturePath -Encoding utf8
    $pdfPath = Join-Path $auditDir 'fixture-report.pdf'
    $printArgs = @('--headless=new', '--disable-gpu', '--disable-background-networking', '--disable-component-update', '--no-first-run',
        ('--user-data-dir="' + (Join-Path $auditDir 'profile-print') + '"'), ('--print-to-pdf="' + $pdfPath + '"'), '--no-pdf-header-footer', ([uri]$fixturePath).AbsoluteUri)
    $printProcess = Start-Process -FilePath $browserPath -ArgumentList $printArgs -WindowStyle Hidden -RedirectStandardOutput (Join-Path $auditDir 'print-stdout.txt') -RedirectStandardError (Join-Path $auditDir 'print-stderr.txt') -PassThru
    if (-not $printProcess.WaitForExit(25000)) { $printProcess.Kill(); throw 'Browser print timed out.' }
    if ($printProcess.ExitCode -ne 0) { throw 'Browser print failed.' }
    $pdf = [IO.File]::ReadAllBytes($pdfPath)
    if ($pdf.Length -lt 1000 -or [Text.Encoding]::ASCII.GetString($pdf, 0, 5) -ne '%PDF-') { throw 'Browser print did not create a PDF.' }
    Write-Output 'PASS offline report prints to PDF'
    Write-Output "Audit evidence: $auditDir"
    if ($reports.results | Where-Object { -not $_.pass }) { throw 'Browser scenario failures remain.' }
} finally {
    Pop-Location
}
