@echo off
set PYTHONUTF8=1
set PYTHONIOENCODING=utf-8
rem Lance les bots et les relance automatiquement s'ils s'arretent (lance par Windows a l'ouverture de session).
cd /d "%~dp0.."
:boucle
echo ===== Demarrage %date% %time% ===== >> tradebots.log
python main.py >> tradebots.log 2>&1
echo Les bots se sont arretes, redemarrage dans 30 secondes... >> tradebots.log
timeout /t 30 /nobreak >nul
goto boucle
