@echo off
rem Met TradeBots a jour depuis tradebots.corpushovdjo.com, sans toucher a tes reglages (config.yaml) ni a ton historique.
chcp 65001 >nul
set "TB_HERE=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$m='#'+'PS'+'#'; iex ((Get-Content -Raw -Encoding UTF8 '%~f0') -split $m,2)[1]"
echo.
pause
exit /b
#PS#
$ErrorActionPreference = 'Stop'
function Ok($t) { Write-Host "  OK  $t" -ForegroundColor Green }
Write-Host ""
Write-Host "  === Mise a jour de TradeBots ===" -ForegroundColor Cyan
Write-Host ""
# 1. Trouver le dossier des bots (celui de la tache planifiee, sinon celui de ce fichier)
$root = $null
$task = Get-ScheduledTask -TaskName 'TradeBots' -ErrorAction SilentlyContinue
if ($task -and $task.Actions[0].WorkingDirectory -and (Test-Path (Join-Path $task.Actions[0].WorkingDirectory 'main.py'))) { $root = $task.Actions[0].WorkingDirectory }
foreach ($c in @($env:TB_HERE, (Join-Path $env:TB_HERE '..'), (Join-Path $env:TB_HERE 'TradeBots'))) {
    if (-not $root -and $c -and (Test-Path (Join-Path $c 'main.py'))) { $root = (Resolve-Path $c).Path }
}
if (-not $root) { Write-Host "  Je ne trouve pas le dossier TradeBots. Mets ce fichier dans le dossier TradeBots et relance-le." -ForegroundColor Red; return }
Ok "Dossier des bots : $root"
# 2. Telecharger la derniere version
$tmp = Join-Path $env:TEMP ("tb-maj-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Invoke-WebRequest -UseBasicParsing -Uri ("https://tradebots.corpushovdjo.com/TradeBots.zip?" + (Get-Random)) -OutFile "$tmp\tb.zip"
Expand-Archive -Path "$tmp\tb.zip" -DestinationPath "$tmp\x" -Force
$src = Join-Path $tmp 'x\TradeBots'
if (-not (Test-Path (Join-Path $src 'main.py'))) { Write-Host "  Le fichier telecharge est incomplet. Reessaie plus tard." -ForegroundColor Red; return }
Ok "Nouvelle version telechargee"
# 3. Copier par-dessus, SANS toucher aux reglages ni a l'historique
$keep = @('config.yaml', 'tradebots.db', 'tradebots.log', 'windows\start.bat', 'METTRE-A-JOUR.bat')
Get-ChildItem -Path $src -Recurse -File | ForEach-Object {
    $rel = $_.FullName.Substring($src.Length + 1)
    if ($keep -contains $rel -or $rel -like '*.db' -or $rel -like '*.log') { return }
    $dst = Join-Path $root $rel
    New-Item -ItemType Directory -Force -Path (Split-Path $dst) | Out-Null
    Copy-Item -LiteralPath $_.FullName -Destination $dst -Force
}
Get-ChildItem -Path $root -Recurse -Directory -Filter '__pycache__' | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force $tmp
Ok "Fichiers mis a jour (tes reglages et ton historique sont gardes)"
# 4. Redemarrer les bots : on arrete main.py, la boucle de demarrage le relance toute seule
$p = Get-CimInstance Win32_Process -Filter "Name='python.exe' OR Name='pythonw.exe'" | Where-Object { $_.CommandLine -like '*main.py*' }
if ($p) { $p | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }; Ok "Bots arretes : ils redemarrent tout seuls dans 30 secondes" }
elseif ($task) { Start-ScheduledTask -TaskName 'TradeBots'; Ok "Bots demarres" }
Write-Host ""
Write-Host "  C'est fini ! Dans 1 minute, ouvre l'application sur ton telephone." -ForegroundColor Green
