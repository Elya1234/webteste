#!/usr/bin/env bash
# Veille PAC (Mac / Linux) : lance le serveur et les robots, et les relance automatiquement en cas de coupure.
cd "$(dirname "$0")"
# Empêche la mise en veille sur Mac pendant que la veille tourne
if command -v caffeinate >/dev/null; then CAF="caffeinate -is"; else CAF=""; fi
while true; do
  echo "[$(date)] Démarrage de la veille — tableau de bord : http://localhost:8787"
  $CAF node --no-warnings src/server.js
  echo "[$(date)] Arrêt inattendu, redémarrage dans 10 secondes…"
  sleep 10
done
