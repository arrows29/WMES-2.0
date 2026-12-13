$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$app = Join-Path $root 'src\main\resources\static\app.js'
$css = Join-Path $root 'src\main\resources\static\styles.css'
$controllerSource = Join-Path $PSScriptRoot 'src\main\java\in\wmes\api\ReportsController.java'
$controllerTarget = Join-Path $root 'src\main\java\in\wmes\api\ReportsController.java'
$repoSource = Join-Path $PSScriptRoot 'src\main\java\in\wmes\repo\TimeStudyStandardRepository.java'
$repoTarget = Join-Path $root 'src\main\java\in\wmes\repo\TimeStudyStandardRepository.java'
$fragments = @('reports-a36.js','reports-a37a38.js')
foreach ($p in @($app,$css,$controllerSource,$repoSource)) { if (-not (Test-Path $p)) { throw "Required file not found: $p" } }
Copy-Item $app "$app.a37-a38-backup" -Force
Copy-Item $css "$css.a37-a38-backup" -Force
$appText = Get-Content -Raw -Encoding UTF8 $app
$routeOld = 'else if(p==="time")renderTimeStudy();else document.getElementById("pagebody").innerHTML='
$routeNew = 'else if(p==="time")renderTimeStudy();else if(p==="reports")renderReports();else document.getElementById("pagebody").innerHTML='
if (-not $appText.Contains('else if(p==="reports")renderReports()')) {
  if (-not $appText.Contains($routeOld)) { throw 'Could not locate the navigation route for Reports. No app.js changes saved.' }
  $appText = $appText.Replace($routeOld,$routeNew)
}
$marker = 'document.querySelectorAll("[data-page]")'
if (-not $appText.Contains($marker)) { throw 'Could not locate app.js fragment insertion point.' }
if (-not $appText.Contains('let wmesReportRows')) {
  $frag = Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot 'reports-a36.js')
  $appText = $appText.Replace($marker,($frag + "`r`n" + $marker))
}
if (-not $appText.Contains('let wmesA37Rows')) {
  $frag = Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot 'reports-a37a38.js')
  $appText = $appText.Replace($marker,($frag + "`r`n" + $marker))
}
Set-Content -Path $app -Value $appText -Encoding UTF8
$cssText = Get-Content -Raw -Encoding UTF8 $css
if (-not $cssText.Contains('/* A36 — Reports & Analytics */')) { Add-Content -Path $css -Value ("`r`n" + (Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot 'reports-a36.css'))) -Encoding UTF8 }
if (-not $cssText.Contains('/* A37-A38 shift performance and incentive reports */')) { Add-Content -Path $css -Value ("`r`n" + (Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot 'reports-a37a38.css'))) -Encoding UTF8 }
Copy-Item $controllerSource $controllerTarget -Force
if (-not (Test-Path $repoTarget)) { Copy-Item $repoSource $repoTarget -Force }
Write-Host 'A37 and A38 Reports & Analytics installed. A36 Reports route and screen are restored if missing.' -ForegroundColor Green
Write-Host 'Backups: app.js.a37-a38-backup and styles.css.a37-a38-backup'
