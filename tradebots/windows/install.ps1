# Installation de TradeBots sur un ordinateur Windows qui reste allumé (PC ou VPS).
# Lancé par INSTALLER.bat. On peut le relancer sans risque pour changer les réglages.
$ErrorActionPreference = 'Stop'
$Root = Split-Path $PSScriptRoot -Parent
Set-Location $Root

function Titre($t) { Write-Host ""; Write-Host "=== $t ===" -ForegroundColor Cyan }
function Ok($t) { Write-Host "  OK  $t" -ForegroundColor Green }
function Info($t) { Write-Host "  $t" }
function Attention($t) { Write-Host "  !!  $t" -ForegroundColor Yellow }
function Recharger-Path {
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}
function A-Python {
    try { $v = & python --version 2>&1; return ($LASTEXITCODE -eq 0 -and "$v" -match 'Python 3\.(1[1-9]|[2-9]\d)') } catch { return $false }
}

Write-Host "TradeBots - installation automatique" -ForegroundColor Cyan
Info "Dossier : $Root"

# ---------------------------------------------------------------- 1. Python
Titre "1/6  Python"
if (-not (A-Python)) {
    Info "Python 3.11+ introuvable : installation (2-3 minutes)..."
    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
        Attention "Installe Python 3.12 depuis https://www.python.org/downloads/ (coche « Add Python to PATH »),"
        Attention "puis double-clique à nouveau sur INSTALLER.bat."
        Start-Process "https://www.python.org/downloads/"
        exit 1
    }
    winget install -e --id Python.Python.3.12 --scope user --accept-package-agreements --accept-source-agreements
    Recharger-Path
    if (-not (A-Python)) {
        Attention "Python n'est pas encore visible. Ferme cette fenêtre et double-clique à nouveau sur INSTALLER.bat."
        exit 1
    }
}
Ok (& python --version)

# ---------------------------------------------------------------- 2. Bibliothèques
Titre "2/6  Bibliothèques des bots"
& python -m pip install --upgrade pip --quiet
& python -m pip install -r requirements.txt --quiet
if ($LASTEXITCODE -ne 0) { Attention "L'installation des bibliothèques a échoué (voir le message ci-dessus)."; exit 1 }
Ok "pandas, MetaTrader5, tableau de bord : installés"

# ---------------------------------------------------------------- 3. MetaTrader 5
Titre "3/6  MetaTrader 5"
$mt5 = @("$env:ProgramFiles\*\terminal64.exe", "${env:ProgramFiles(x86)}\*\terminal64.exe") | ForEach-Object { Get-ChildItem $_ -ErrorAction SilentlyContinue } | Select-Object -First 1
if ($mt5) { Ok "MetaTrader 5 trouvé : $($mt5.FullName)" }
else {
    Attention "MetaTrader 5 n'est pas installé. Installe celui de ton broker (sur son site), connecte-toi une fois,"
    Attention "puis dans Outils > Options > Expert Advisors coche « Autoriser le trading algorithmique »."
    Read-Host "  Appuie sur Entrée quand c'est fait (ou pour continuer quand même)"
}
Info "Rappel : dans MT5, le bouton « Algo Trading » de la barre d'outils doit être vert."

# ---------------------------------------------------------------- 4. Réglages
Titre "4/6  Ton compte"
Info "1 = compte DÉMO (argent fictif, conseillé pour commencer)"
Info "2 = compte RÉEL (vrai argent)"
Info "3 = simulation (sans MetaTrader, pour essayer)"
$choix = Read-Host "  Ton choix [1]"
$mode = @{ '2' = 'mt5_live'; '3' = 'paper' }[$choix]; if (-not $mode) { $mode = 'mt5_demo' }
if ($mode -eq 'mt5_live') {
    Attention "Mode RÉEL : les bots passeront de vrais ordres avec ton argent."
    if ((Read-Host "  Tape OUI en majuscules pour confirmer") -cne 'OUI') { $mode = 'mt5_demo'; Info "Pas confirmé : on reste en DÉMO." }
}
$env:TB_MODE = $mode
if ($mode -ne 'paper') {
    $env:TB_LOGIN = Read-Host "  Numéro de compte MT5 (ex : 12345678)"
    $sec = Read-Host "  Mot de passe de trading MT5" -AsSecureString
    $env:TB_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
    $env:TB_SERVER = Read-Host "  Serveur MT5 (affiché à la connexion dans MT5, ex : ICMarketsSC-Demo)"
}
do {
    $sec = Read-Host "  Choisis le mot de passe de l'application sur ton téléphone (8 caractères minimum)" -AsSecureString
    $env:TB_APP_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
} while ($env:TB_APP_PASSWORD.Length -lt 8)
& python windows\configure.py config.yaml
Remove-Item Env:TB_PASSWORD, Env:TB_APP_PASSWORD -ErrorAction SilentlyContinue
if ($LASTEXITCODE -ne 0) { Attention "Impossible d'écrire config.yaml."; exit 1 }
Ok "Réglages enregistrés dans config.yaml (mode : $mode)"
Info "Pense à vérifier les noms des marchés (liste « symbols ») : selon le broker, l'or s'appelle XAUUSD, GOLD ou XAUUSD.m"

# ---------------------------------------------------------------- 5. Démarrage automatique
Titre "5/6  Démarrage automatique"
try {
    powercfg /change standby-timeout-ac 0 | Out-Null
    powercfg /change hibernate-timeout-ac 0 | Out-Null
    Ok "Mise en veille désactivée (sur secteur)"
} catch { Attention "Impossible de désactiver la veille : fais-le dans Paramètres > Système > Alimentation." }

$action = New-ScheduledTaskAction -Execute "$Root\windows\start.bat" -WorkingDirectory $Root
$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName 'TradeBots' -Action $action -Trigger $trigger -Settings $settings `
    -Description 'Équipe de bots de trading (relance automatique)' -Force | Out-Null
Ok "Les bots démarrent tout seuls à chaque ouverture de session Windows"
Info "Pour qu'ils repartent aussi après une coupure de courant ou une mise à jour : active l'ouverture de session"
Info "automatique (touche Windows + R, tape  netplwiz , décoche « Les utilisateurs doivent entrer un nom... »)."

# ---------------------------------------------------------------- 6. Liaison avec le site
Titre "6/6  Liaison avec ton site (tradebots.corpushovdjo.com)"
Info "Tailscale (gratuit) donne à cet ordinateur une adresse https sécurisée que ton site peut joindre."
if ((Read-Host "  Installer et relier maintenant ? (O/n)") -notmatch '^[nN]') {
    if (-not (Get-Command tailscale -ErrorAction SilentlyContinue) -and -not (Test-Path "$env:ProgramFiles\Tailscale\tailscale.exe") -and -not (Get-Command winget -ErrorAction SilentlyContinue)) {
        Attention "Installe Tailscale depuis https://tailscale.com/download/windows puis relance INSTALLER.bat."
        Start-Process "https://tailscale.com/download/windows"
        Start-ScheduledTask -TaskName 'TradeBots'
        Info "Les bots tournent déjà sur ce PC (http://localhost:8000)."
        exit 1
    }
    if (-not (Get-Command tailscale -ErrorAction SilentlyContinue)) {
        $ts = "$env:ProgramFiles\Tailscale\tailscale.exe"
        if (-not (Test-Path $ts)) {
            Info "Installation de Tailscale (Windows peut demander une autorisation : clique sur Oui)..."
            winget install -e --id Tailscale.Tailscale --accept-package-agreements --accept-source-agreements
            for ($i = 0; $i -lt 30 -and -not (Test-Path $ts); $i++) { Start-Sleep -Seconds 2 }
        }
        Recharger-Path
        if (Test-Path $ts) { Set-Alias tailscale $ts -Scope Script }
        else {
            Attention "Tailscale ne s'est pas installé tout seul. Installe-le depuis la page qui s'ouvre,"
            Attention "connecte-toi dedans, puis double-clique à nouveau sur INSTALLER.bat."
            Start-Process "https://tailscale.com/download/windows"
            Start-ScheduledTask -TaskName 'TradeBots'
            Info "Les bots tournent déjà sur ce PC (http://localhost:8000)."
            exit 1
        }
    }
    Info "Une page de connexion Tailscale va s'ouvrir : crée ton compte (Google, Microsoft...) et connecte-toi."
    tailscale up
    Info "Ouverture de l'accès https vers les bots (port 8000)..."
    Info "Si Tailscale affiche un lien pour activer « Funnel », ouvre-le, active-le, puis reviens ici."
    tailscale funnel --bg 8000
    $dns = "$((tailscale status --json | ConvertFrom-Json).Self.DNSName)".TrimEnd('.')
    if ($dns) {
        $url = "https://$dns"
        $lien = "https://tradebots.corpushovdjo.com/?bots=$url"
        Set-Content -Path "$Root\ADRESSE-DES-BOTS.txt" -Value "Adresse des bots : $url`r`nLien a ouvrir sur le telephone : $lien" -Encoding UTF8
        Ok "Adresse de tes bots : $url"
        Info "Ouvre ce lien sur ton téléphone (envoie-le-toi par mail ou WhatsApp) :"
        Write-Host "  $lien" -ForegroundColor Green
        Info "puis entre le mot de passe de l'application. (Lien enregistré dans ADRESSE-DES-BOTS.txt)"
    } else { Attention "Adresse Tailscale introuvable : tape  tailscale funnel status  pour la voir." }
} else {
    Info "Sans Tailscale : sur le même Wi-Fi, ouvre http://ADRESSE-DE-CE-PC:8000 (ipconfig > Adresse IPv4)."
}

# ---------------------------------------------------------------- Lancement
Titre "C'est prêt"
# Des bots tournent déjà avec les anciens réglages ? On les arrête : la boucle les relance avec les nouveaux.
$old = Get-CimInstance Win32_Process -Filter "Name='python.exe' OR Name='pythonw.exe'" | Where-Object { $_.CommandLine -like '*main.py*' }
if ($old) { $old | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }; Ok "Anciens bots arrêtés : ils redémarrent avec les nouveaux réglages" }
Start-ScheduledTask -TaskName 'TradeBots'
Ok "Les bots tournent. Journal : $Root\tradebots.log"
Info "Sur ce PC : http://localhost:8000"
Info "Pour les arrêter : Planificateur de tâches > TradeBots > Désactiver (ou bouton Pause dans l'application)."
