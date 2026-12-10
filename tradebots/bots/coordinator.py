"""BOT 5 — COORDINATEUR : chef d'équipe. Fait tourner les bots dans l'ordre et applique tes commandes."""
import re
import time

from .analyst import AnalystBot
from .executor import ExecutorBot
from .risk import RiskBot
from .scanner import ScannerBot


class Coordinator:
    name = "Coordinateur"

    def __init__(self, broker, store, cfg):
        self.broker, self.store, self.cfg = broker, store, cfg
        self.scanner = ScannerBot(broker, store, cfg)
        self.analyst = AnalystBot(store, cfg)
        self.risk = RiskBot(broker, store, cfg)
        self.executor = ExecutorBot(broker, store)
        self.cycle = 0
        self.known = {}  # positions vues au tour précédent (ticket -> position)
        self.opened_at = {}

    def handle_controls(self):
        if self.store.get_control("close_all"):
            self.store.set_control("close_all", False)
            self.store.set_control("paused", True)
            msgs = self.broker.close_all()
            self.store.log(self.name, "KILL SWITCH : tout fermé et pause. " + "; ".join(msgs), "error")
            self.store.say(self.name, "Équipe",
                           f"Ordre du patron : tout fermer. {len(msgs)} position(s) fermée(s), tout le monde en pause.",
                           kind="alert")

    def track_closed(self, positions):
        """Repère les positions disparues depuis le tour précédent : SL, TP ou fermeture manuelle."""
        now = {p["ticket"]: p for p in positions}
        for t in now:
            self.opened_at.setdefault(t, time.time())
        for t, p in self.known.items():
            if t in now:
                continue
            info = self.broker.closed_info(t) if hasattr(self.broker, "closed_info") else None
            info = info or {"exit": p.get("price"), "pnl": p.get("profit", 0), "why": "fermée"}
            pnl = float(info["pnl"] or 0)
            self.store.add_trade({**p, "ts_open": self.opened_at.pop(t, None), "exit": info["exit"],
                                  "pnl": pnl, "why": info["why"]})
            if pnl >= 0:
                cid = self.store.say(self.name, "Équipe",
                                     f"{p['symbol']} clôturé ({info['why']}) : +{pnl:.2f}. Bien joué l'équipe !",
                                     kind="win", data={"pnl": pnl, "symbol": p["symbol"]})
                for bot, e in (("Analyste", "🎉"), ("Risk", "👏"), ("Scanner", "🔭"), ("Exécuteur", "💪")):
                    self.store.react(cid, bot, e)
            else:
                cid = self.store.say(self.name, "Équipe",
                                     f"{p['symbol']} clôturé ({info['why']}) : {pnl:.2f}. Perte contenue comme prévu, on continue.",
                                     kind="loss", data={"pnl": pnl, "symbol": p["symbol"]})
                self.store.react(cid, "Risk", "🛡️")
                self.store.react(cid, "Analyste", "😬")
                self.store.say("Risk", "Analyste", f"Pas de panique : sur {p['symbol']} on a perdu ce qui était prévu, pas plus. "
                               "C'est le stop qui fait son travail.", kind="info", reply_to=cid)
        self.known = now

    def snapshot(self):
        acc = self.broker.get_account()
        pos = self.broker.get_positions()
        self.track_closed(pos)
        self.store.add_equity(acc["balance"], acc["equity"])
        self.store.set_state("account", acc)
        self.store.set_state("positions", pos)
        self.store.set_state("cycle", self.cycle)
        self.store.set_state("heartbeat", time.time())
        return acc

    def run_cycle(self):
        self.cycle += 1
        self.broker.step()
        if hasattr(self.broker, "pop_closed"):
            for m in self.broker.pop_closed():
                self.store.log(self.name, m)
        self.handle_controls()
        acc = self.snapshot()
        self.risk.daily_check(acc)

        if self.store.get_control("paused"):
            if self.cycle % 10 == 1:
                self.store.log(self.name, "En pause — les positions ouvertes gardent leurs SL/TP.")
            return
        candidates = self.scanner.run()
        busy = {p['symbol'] for p in self.broker.get_positions()}
        candidates = {k: v for k, v in candidates.items() if k not in busy}  # déjà en position : on n'analyse pas
        signals = self.analyst.run(candidates)
        approved = self.risk.run(signals)
        self.executor.run(approved)
        self.snapshot()


HELP = ("Tu peux m'écrire : « pause », « reprends », « bilan », « positions », « marchés » ou « aide ». "
        "Pour tout fermer, utilise le bouton ⛔ (il demande une confirmation).")


def answer_user(store, text):
    """Le Coordinateur répond à un message écrit depuis l'application."""
    q = text.strip()
    uid = store.say("Toi", "Coordinateur", q[:500], kind="user")
    low = q.lower()
    words = set(re.findall(r"\w+", low))
    if "pause" in low or words & {"stop", "arrête", "arrete", "stoppe"}:
        store.set_control("paused", True)
        store.log("Toi", "Pause demandée depuis la discussion")
        store.react(uid, "Coordinateur", "👌")
        reply = "Compris, l'équipe se met en pause. Les positions ouvertes gardent leurs SL/TP."
    elif any(w in low for w in ("reprend", "repars", "relance")) or words & {"go", "start", "continue"}:
        store.set_control("paused", False)
        store.set_control("daily_stop", False)
        store.log("Toi", "Reprise demandée depuis la discussion")
        store.react(uid, "Coordinateur", "🚀")
        reply = "C'est reparti ! Le Scanner relance la recherche au prochain tour."
    elif any(w in low for w in ("bilan", "stat", "résultat", "resultat", "combien", "statut", "status")):
        s, acc = store.stats(), store.get_state("account", {})
        wr = f"{s['win_rate']} % de trades gagnants" if s["win_rate"] is not None else "aucun trade clôturé encore"
        reply = (f"Équité {acc.get('equity', '–')} {acc.get('currency', '')}. {s['trades']} trade(s) clôturé(s), {wr}, "
                 f"P&L total {s['total_pnl']:+.2f}. {s['signals']} signal(s) proposés : {s['executed']} exécutés, "
                 f"{s['vetoed']} refusés par Risk.")
    elif "position" in low:
        pos = store.get_state("positions", [])
        reply = ("Positions ouvertes : " + "; ".join(f"{p['symbol']} {p['side']} {p['volume']} lot ({p['profit']:+.2f})" for p in pos)
                 if pos else "Aucune position ouverte, on attend une bonne occasion.")
    elif any(w in low for w in ("marché", "marche", "scan", "top")):
        rows = store.last_scan()["rows"][:4]
        reply = ("Top du Scanner : " + ", ".join(f"{r['symbol']} ({r['direction']}, score {r['score']})" for r in rows)
                 if rows else "Le Scanner n'a pas encore fini son premier tour.")
    elif any(w in low for w in ("ferme", "kill", "vend tout")):
        reply = "Pour tout fermer, appuie sur le bouton ⛔ Tout fermer : je préfère une confirmation pour ça."
    elif any(w in low for w in ("aide", "help", "?")):
        reply = HELP
    else:
        store.react(uid, "Coordinateur", "👍")
        reply = "Bien reçu. " + HELP
    store.say("Coordinateur", "Toi", reply, kind="answer", reply_to=uid)
    return reply
