$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$app = Join-Path $root 'src\main\resources\static\app.js'
$css = Join-Path $root 'src\main\resources\static\styles.css'
$controllerSource = Join-Path $PSScriptRoot 'src\main\java\in\wmes\api\ReportsController.java'
$controllerTarget = Join-Path $root 'src\main\java\in\wmes\api\ReportsController.java'
$jsFragment = Join-Path $PSScriptRoot 'reports-a36.js'
$cssFragment = Join-Path $PSScriptRoot 'reports-a36.css'

foreach ($p in @($app,$css,$controllerSource,$jsFragment,$cssFragment)) {
    if (-not (Test-Path $p)) { throw "Required file not found: $p" }
}
if (-not (Test-Path (Split-Path $controllerTarget -Parent))) { New-Item -ItemType Directory -Force -Path (Split-Path $controllerTarget -Parent) | Out-Null }

$appText = Get-Content -Raw -Encoding UTF8 $app
$oldRoute = 'else if(p==="time")renderTimeStudy();else document.getElementById("pagebody").innerHTML='
$newRoute = 'else if(p==="time")renderTimeStudy();else if(p==="reports")renderReports();else document.getElementById("pagebody").innerHTML='
if ($appText.Contains('else if(p==="reports")renderReports()')) {
    Write-Host 'A36 Reports route already exists in app.js; skipping route insertion.' -ForegroundColor Yellow
} elseif ($appText.Contains($oldRoute)) {
    Copy-Item $app ("$app.a36-backup") -Force
    $appText = $appText.Replace($oldRoute,$newRoute)
    $marker = 'document.querySelectorAll("[data-page]")'
    if (-not $appText.Contains($marker)) { throw 'Could not locate the app.js insertion point. No JS fragment was added.' }
    $fragment = Get-Content -Raw -Encoding UTF8 $jsFragment
    $appText = $appText.Replace($marker,($fragment + "`r`n" + $marker))
    Set-Content -Path $app -Value $appText -Encoding UTF8
} else {
    throw 'Could not find the expected navigation route in app.js. No app.js changes were made.'
}

$cssText = Get-Content -Raw -Encoding UTF8 $css
if (-not $cssText.Contains('/* A36 — Reports & Analytics */')) {
    Copy-Item $css ("$css.a36-backup") -Force
    Add-Content -Path $css -Value ("`r`n" + (Get-Content -Raw -Encoding UTF8 $cssFragment)) -Encoding UTF8
}
Copy-Item $controllerSource $controllerTarget -Force
Write-Host 'A36 Reports & Analytics source files installed.' -ForegroundColor Green
Write-Host 'Backups created as app.js.a36-backup and styles.css.a36-backup.'
Write-Host 'The Reports screen reads existing production_runs records; no database records are changed.'
