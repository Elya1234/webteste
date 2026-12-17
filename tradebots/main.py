"""Lance l'équipe de bots + le tableau de bord.

    python main.py                 # selon config.yaml
    python main.py --mode paper    # forcer la simulation
    python main.py --cycles 50     # s'arrête après 50 tours (tests)
"""
import argparse
import sys
import threading
import time

import yaml

from bots.coordinator import Coordinator
from storage import Storage


def build_broker(cfg, store):
    mode = cfg["mode"]
    if mode == "paper":
        from brokers.paper_broker import PaperBroker
        return PaperBroker(cfg["paper"]["starting_balance"])
    if mode in ("mt5_demo", "mt5_live"):
        from brokers.mt5_broker import MT5Broker
        b = MT5Broker(cfg["mt5"])
        info = b.connect()
        if mode == "mt5_demo" and not b.is_demo:
            sys.exit("⛔ mode mt5_demo mais le compte connecté est RÉEL. Arrêt par sécurité.")
        if mode == "mt5_live" and b.is_demo:
            store.log("Coordinateur", "Attention : mode mt5_live mais le compte est un compte démo.", "warn")
        store.log("Coordinateur", f"Connecté à MT5 : compte {info.login} ({info.server}), {info.balance} {info.currency}")
        found, mapping, missing = b.resolve_symbols(cfg["symbols"])
        renamed = [f"{k} → {v}" for k, v in mapping.items() if k != v]
        if renamed:
            store.log("Scanner", "Noms des marchés chez ce broker : " + ", ".join(renamed))
        if missing:
            store.log("Scanner", "Marchés introuvables chez ce broker (ignorés) : " + ", ".join(missing), "warn")
            store.say("Scanner", "Toi", "Je ne trouve pas ces marchés chez ton broker : " + ", ".join(missing)
                      + ". Je travaille sans eux. Tu peux corriger leurs noms dans config.yaml (liste symbols).", kind="alert")
        if not found:
            sys.exit("⛔ Aucun des marchés de config.yaml n'existe chez ce broker : vérifie la liste « symbols ».")
        cfg["symbols"] = found
        store.say("Coordinateur", "Équipe", f"Connecté au compte {info.login} chez {info.company} ({info.server}). "
                  f"{len(found)} marchés disponibles : " + ", ".join(found) + ". Au travail !")
        return b
    if mode in ("binance_demo", "binance_live"):
        from brokers.binance_broker import BinanceBroker
        bcfg = cfg.get("binance") or {}
        network = "live" if mode == "binance_live" else bcfg.get("demo_network", "testnet")
        b = BinanceBroker(bcfg, store, network)
        try:
            acc = b.connect()
        except Exception as e:
            store.say("Coordinateur", "Toi", f"Je n'arrive pas à me connecter à Binance : {e}", kind="alert")
            sys.exit(f"⛔ Connexion Binance impossible : {e}")
        cfg["can_short"] = False
        wanted = bcfg.get("symbols") or cfg["symbols"]
        found, mapping, missing = b.resolve_symbols(wanted)
        if missing:
            store.say("Scanner", "Toi", "Ces marchés n'existent pas chez Binance : " + ", ".join(missing)
                      + ". Je travaille sans eux.", kind="alert")
        if not found:
            sys.exit("⛔ Aucun des marchés demandés n'existe chez Binance : vérifie binance > symbols dans config.yaml.")
        cfg["symbols"] = found
        store.log("Coordinateur", f"Connecté à {acc['name']} : {acc['equity']} {acc['currency']}")
        store.say("Coordinateur", "Équipe", f"Connecté à {acc['name']} ({acc['equity']} {acc['currency']}). "
                  f"{len(found)} cryptos surveillées : " + ", ".join(found)
                  + ". En spot on ne fait que des achats, protégés chez Binance par un stop et un objectif. Au travail !")
        return b
    sys.exit(f"Mode inconnu : {mode}")


PROBLEMS = [  # erreur technique -> explication simple pour l'application
    ("authorization failed", "MetaTrader refuse le mot de passe ou le compte. Vérifie le mot de passe MT5 (relance INSTALLER.bat)."),
    ("invalid account", "MetaTrader refuse le compte : vérifie le numéro, le mot de passe et le serveur (relance INSTALLER.bat)."),
    ("ipc", "MetaTrader 5 ne répond pas. Ouvre MetaTrader 5 sur le PC (un seul à la fois) et attends qu'il soit connecté."),
    ("terminal", "MetaTrader 5 ne répond pas. Ouvre MetaTrader 5 sur le PC et attends qu'il soit connecté."),
    ("est réel", "MetaTrader est sur le compte RÉEL mais les bots sont réglés en DÉMO : relance INSTALLER.bat et choisis 2."),
    ("introuvable", "Le paquet MetaTrader5 ou le compte est introuvable : relance INSTALLER.bat."),
]


def explain(err):
    low = err.lower()
    for key, txt in PROBLEMS:
        if key in low:
            return txt
    return "Les bots n'arrivent pas à se connecter. Vérifie que MetaTrader 5 est ouvert et connecté."


def connect_with_retry(cfg, store, args):
    """Si la connexion échoue, l'application reste en ligne et explique le problème ; on réessaie chaque minute."""
    import copy
    said = None
    while True:
        try:
            c = copy.deepcopy(cfg)
            b = build_broker(c, store)
            cfg.update(c)
            if store.get_state("problem"):
                store.say("Coordinateur", "Toi", "✅ Problème réglé : les bots sont connectés.", kind="info")
            store.set_state("problem", None)
            return b
        except (Exception, SystemExit) as e:
            if args.no_dashboard:
                raise
            err = str(e) or e.__class__.__name__
            txt = explain(err)
            store.set_state("problem", {"text": txt, "detail": err[:200], "ts": time.time()})
            if txt != said:
                store.say("Coordinateur", "Toi", "⚠️ " + txt, kind="alert")
                said = txt
            store.log("Coordinateur", f"Connexion impossible ({err}). Nouvel essai dans 60 s.", "error")
            time.sleep(60)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", default="config.yaml")
    ap.add_argument("--mode", choices=["paper", "mt5_demo", "mt5_live", "binance_demo", "binance_live"])
    ap.add_argument("--cycles", type=int, default=0)
    ap.add_argument("--no-dashboard", action="store_true")
    args = ap.parse_args()

    with open(args.config, encoding="utf-8") as f:
        cfg = yaml.safe_load(f)
    if args.mode:
        cfg["mode"] = args.mode

    if cfg["mode"] in ("mt5_live", "binance_live") and cfg.get("confirm_live") is not True:
        sys.exit("⛔ Mode RÉEL bloqué : mets 'confirm_live: true' dans config.yaml quand tu es prêt.\n"
                 "   Conseil : fais d'abord tourner les bots plusieurs semaines en démo (mt5_demo ou binance_demo).")

    if cfg["mode"].endswith("_live") and cfg["database"] == "tradebots.db":
        cfg["database"] = "tradebots-live.db"  # compte réel : historique, tirelire et statistiques à part de la démo
    store = Storage(cfg["database"])
    if not args.no_dashboard:
        import uvicorn
        from dashboard.app import create_app
        app = create_app(store, cfg)
        d = cfg["dashboard"]
        threading.Thread(target=uvicorn.run, args=(app,),
                         kwargs={"host": d["host"], "port": d["port"], "log_level": "warning"}, daemon=True).start()
        store.log("Coordinateur", f"Application : http://localhost:{d['port']} (ou http://IP-DE-CE-PC:{d['port']} sur ton téléphone)")
        if str(d.get("password") or "") in ("", "change-moi"):
            store.log("Coordinateur", "⚠️ Change le mot de passe de l'application dans config.yaml (dashboard > password) !", "warn")

    broker = connect_with_retry(cfg, store, args)
    team = Coordinator(broker, store, cfg)

    wait = cfg["paper_cycle_seconds"] if cfg["mode"] == "paper" else cfg["cycle_seconds"]
    store.log("Coordinateur", f"Équipe démarrée en mode {cfg['mode']} — un tour toutes les {wait}s")
    try:
        while True:
            try:
                team.run_cycle()
            except Exception as e:
                store.log("Coordinateur", f"Erreur pendant le tour : {e}", "error")
            if args.cycles and team.cycle >= args.cycles:
                break
            time.sleep(wait)
    except KeyboardInterrupt:
        store.log("Coordinateur", "Arrêt demandé (Ctrl+C). Les positions ouvertes restent protégées par leurs SL/TP.")
    finally:
        broker.shutdown()


if __name__ == "__main__":
    main()
