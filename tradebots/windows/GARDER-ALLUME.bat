@echo off
chcp 65001 >nul
echo.
echo   === Garder le PC toujours allume pour les bots ===
echo.
rem Branche sur secteur : jamais de mise en veille ni d'hibernation (l'ecran, lui, peut s'eteindre)
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
powercfg /change monitor-timeout-ac 10
powercfg /change disk-timeout-ac 0
rem Quand on ferme le couvercle (PC portable) : ne rien faire
powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0
powercfg /setdcvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0
rem Pas de mise en veille non plus sur batterie (en cas de coupure de courant)
powercfg /change standby-timeout-dc 0
powercfg /change hibernate-timeout-dc 0
powercfg /setactive SCHEME_CURRENT
echo   OK  Plus de mise en veille
echo   OK  Couvercle ferme = le PC continue de tourner
echo   OK  L'ecran s'eteint apres 10 min (normal, les bots continuent)
echo.
echo   C'est fini ! Laisse le PC branche sur le secteur.
echo.
pause
