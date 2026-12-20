@echo off
REM Veille PAC : lance le serveur et les robots, et les relance automatiquement en cas de coupure.
REM Laissez cette fenetre ouverte (et l'ordinateur allume, sans mise en veille).
cd /d "%~dp0"
title Veille pompe a chaleur
:boucle
echo [%date% %time%] Demarrage de la veille... Tableau de bord : http://localhost:8787
node --no-warnings src/server.js
echo [%date% %time%] Arret inattendu, redemarrage dans 10 secondes...
timeout /t 10 /nobreak >nul
goto boucle
