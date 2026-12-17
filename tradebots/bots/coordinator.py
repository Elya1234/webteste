"""BOT 5 — COORDINATEUR : chef d'équipe. Fait tourner les bots dans l'ordre et applique tes commandes."""
import re
import time

from .analyst import AnalystBot
from .executor import ExecutorBot
from .hunter import HunterBot
from .doctor import DoctorBot
from .humble import HumbleBot
from .judge import ControllerBot, JudgeBot
from .mentor import MentorBot
from .news import NewsBot, SentinelBot
from .risk import RiskBot
from .safety import AccountantBot, CoachBot, GuardianBot, NightWatchBot
from .scanner import ScannerBot
from .shield import BalanceBot, BreakerBot, RadarBot, WatchtowerBot
from .wise import SaverBot, SeerBot
from .school import ProfessorBot, TrainerBot
from .sprinter import SprinterBot
from .strategies import ReboundBot, WaveBot


class Coordinator:
    name = "Coordinateur"

    def __init__(self, broker, store, cfg):
        self.broker, self.store, self.cfg = broker, store, cfg
        self.scanner = ScannerBot(broker, store, cfg)
        self.analyst = AnalystBot(store, cfg)
        self.hunter = HunterBot(store, cfg)
        self.sprinter = SprinterBot(broker, store, cfg)
        self.rebound, self.wave = ReboundBot(store, cfg), WaveBot(store, cfg)
        self.guardian = GuardianBot(broker, store, cfg)
        self.veilleur, self.coach = NightWatchBot(store, cfg), CoachBot(store, cfg)
        self.comptable = AccountantBot(store, cfg)
        self.professeur = ProfessorBot(store, cfg)
        self.journaliste, self.sentinelle = NewsBot(store, cfg), SentinelBot(broker, store, cfg)
        self.econome = SaverBot(store, cfg)
        self.mentor = MentorBot(store, cfg)
        self.juge, self.controleur = JudgeBot(store, cfg), ControllerBot(broker, store, cfg)
        self.pas_gourmand = HumbleBot(broker, store, cfg)
        self.analyst.always_on = True  # la méthode de base reste toujours active
        self.trainer = TrainerBot(broker, store, cfg, [self.analyst, self.hunter, self.rebound, self.wave])
        self.voyant = SeerBot(broker, store, cfg, self.trainer, [self.analyst, self.hunter, self.rebound, self.wave])
        self.risk = RiskBot(broker, store, cfg)
        self.risk.saver = self.econome
        self.radar, self.disjoncteur = RadarBot(store, cfg), BreakerBot(store, cfg)
        self.equilibriste, self.vigie = BalanceBot(store, cfg), WatchtowerBot(broker, store, cfg)
        self.docteur = DoctorBot(broker, store, cfg, self.voyant, self.journaliste, self.veilleur, self.radar)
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

    def test_trade(self):
        """Trade d'essai demandé depuis l'application (comptes démo uniquement) : prouve que toute la chaîne marche.
        Stop et objectif serrés (0,5 x ATR) pour qu'il se termine vite, taille calculée par Risk comme d'habitude."""
        if not self.store.get_control("test_trade"):
            return
        self.store.set_control("test_trade", False)
        if self.cfg["mode"] not in ("paper", "mt5_demo", "binance_demo"):
            self.store.say(self.name, "Toi", "Le trade d'essai n'existe qu'en démo. Sur un compte réel, je refuse.", kind="alert")
            return
        from indicators import enrich
        busy = {p["symbol"] for p in self.broker.get_positions()}
        pref = [s for s in self.cfg["symbols"] if s.upper().startswith("EURUSD")] + list(self.cfg["symbols"])
        sym = next((s for s in pref if s not in busy), None)
        if not sym:
            self.store.say(self.name, "Toi", "Tous les marchés ont déjà une position ouverte : pas de trade d'essai.", kind="alert")
            return
        df = enrich(self.broker.get_bars(sym, self.cfg["timeframe"], self.cfg["scanner"]["bars"]), self.cfg["strategy"])
        last = df.iloc[-2]
        price, atr = float(df.iloc[-1]["close"]), float(last["atr"])
        side = "BUY" if last["ema_fast"] >= last["ema_slow"] else "SELL"
        k = 1 if side == "BUY" else -1
        s = {"symbol": sym, "side": side, "entry": price, "atr": atr, "sl": price - k * 0.5 * atr, "tp": price + k * 0.5 * atr,
             "reason": "Trade d'essai demandé par le patron", "bot": self.name}
        s["chat_id"] = self.store.say(self.name, "Risk", f"🧪 Le patron veut un trade d'essai : {side} {sym}. "
                                      "Stop et objectif serrés pour voir le résultat vite. Risk, calcule la taille.", kind="question")
        self.open_and_tag(self.risk.run([s]))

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
            owners = self.store.get_state("owners", {})
            bot = owners.pop(str(t), None)
            self.store.set_state("owners", owners)
            self.store.add_trade({**p, "ts_open": self.opened_at.pop(t, None), "exit": info["exit"],
                                  "pnl": pnl, "why": info["why"], "bot": bot})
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

    def remember_curves(self, pos):
        """Garde la courbe du gain de chaque trade (une valeur par tour) pour l'afficher dans l'application."""
        hist = self.store.get_state("pos_hist", {})
        now = int(time.time())
        for p in pos:
            h = hist.setdefault(str(p["ticket"]), [])
            if not h or now - h[-1][0] >= 20:
                h.append([now, round(float(p.get("profit") or 0), 2)])
                del h[:-150]
        alive = {str(p["ticket"]) for p in pos}
        closed = self.store.get_state("closed_hist", {})
        for t in [t for t in hist if t not in alive]:
            closed[t] = hist.pop(t)
        for t in list(closed)[:-40]:
            closed.pop(t)
        self.store.set_state("pos_hist", hist)
        self.store.set_state("closed_hist", closed)

    def snapshot(self):
        acc = self.broker.get_account()
        self.check_same_account(acc)
        pos = self.broker.get_positions()
        self.track_closed(pos)
        try:
            self.remember_curves(pos)
        except Exception as e:
            self.store.log(self.name, f"Courbes des trades : {e}", "warn")
        self.store.add_equity(acc["balance"], acc["equity"])
        self.store.set_state("account", acc)
        self.store.set_state("positions", pos)
        self.store.set_state("cycle", self.cycle)
        self.store.set_state("heartbeat", time.time())
        return acc

    def check_same_account(self, acc):
        """Sécurité : si quelqu'un change de compte dans MT5 pendant que les bots tournent,
        on s'arrête (start.bat relance proprement et main.py revérifie démo / réel)."""
        login = acc.get("login")
        if login is None:
            return
        first = getattr(self, "_login0", None)
        if first is None:
            self._login0 = login
            first = login
        mode = self.cfg.get("mode", "")
        if login != first or (mode == "mt5_demo" and acc.get("is_demo") is False):
            self.store.log(self.name, f"Compte MT5 changé ({first} → {login}). Arrêt par sécurité, redémarrage propre.", "warn")
            raise SystemExit("Compte MT5 changé : arrêt par sécurité.")

    def funded(self, acc):
        """Compte à 0 € : on attend le dépôt sans rien calculer. Au premier dépôt, on repart de zéro
        (capital protégé, début de journée, début de semaine) avec le vrai montant."""
        if (acc.get("equity") or 0) > 0:
            if self.store.get_state("empty_account"):
                for k in ("empty_account", "capital0", "day", "week", "breaker_until"):
                    self.store.set_state(k, None)
                self.store.say(self.name, "Toi", f"💶 Dépôt reçu : {acc['equity']:.2f} {acc.get('currency', '')}. "
                               "L'équipe se met au travail, prudemment.", kind="info")
            return True
        if not self.store.get_state("empty_account"):
            self.store.set_state("empty_account", True)
            self.store.say(self.name, "Toi", "🔌 Connecté au compte, mais il est à 0. "
                           "Les bots attendent ton dépôt pour commencer.", kind="info")
        return False

    def run_cycle(self):
        self.cycle += 1
        self.broker.step()
        if hasattr(self.broker, "pop_closed"):
            for m in self.broker.pop_closed():
                self.store.log(self.name, m)
        self.handle_controls()
        try:
            self.test_trade()
        except Exception as e:
            self.store.log(self.name, f"Trade d'essai impossible : {e}", "error")
        acc = self.snapshot()
        if not self.funded(acc):
            return
        self.risk.daily_check(acc)
        self.risk.money_at_risk(acc["equity"])
        for job in (lambda: self.docteur.run(self.broker.get_positions(), self.scanner.all),
                    lambda: self.pas_gourmand.run(self.broker.get_positions(), self.scanner.all),
                    lambda: self.guardian.run(self.broker.get_positions()), lambda: self.comptable.run(acc),
                    lambda: self.controleur.run(self.broker.get_positions(), self.scanner.all),
                    self.professeur.lesson, self.trainer.maybe_start, self.journaliste.update, self.mentor.run,
                    self.radar.update, lambda: self.vigie.tick(self.cfg["symbols"])):
            try:
                job()
            except Exception as e:
                self.store.log(self.name, f"Erreur d'un bot de sécurité : {e}", "error")

        if self.store.get_control("paused"):
            if self.cycle % 10 == 1:
                self.store.log(self.name, "En pause — les positions ouvertes gardent leurs SL/TP.")
            return
        candidates = self.scanner.run()
        busy = {p['symbol'] for p in self.broker.get_positions()}
        candidates = {k: v for k, v in candidates.items() if k not in busy}  # déjà en position : on n'analyse pas
        signals = self.analyst.run(candidates)
        free = {k: v for k, v in self.scanner.all.items() if k not in busy}
        for bot, markets in ((self.hunter, free), (self.sprinter, candidates), (self.rebound, free), (self.wave, free)):
            if getattr(bot, "benched", False):
                continue  # mis sur le banc par l'Entraîneur
            try:
                signals += bot.run(markets)
            except Exception as e:
                self.store.log(bot.name, f"Erreur : {e}", "error")
        if signals and self.coach.blocked():
            for s in signals:
                self.store.add_signal(s, 0, "rejeté", "pause du Coach après une série de pertes")
            signals = []
        stop = self.disjoncteur.blocked(self.broker.get_account()["equity"]) if signals else None
        if stop:
            for s in signals:
                self.store.add_signal(s, 0, "rejeté", "Disjoncteur : " + stop)
            signals = []
        proposed = list(signals)  # toutes les idées du tour (pour compter les bots d'accord)
        signals = self.veilleur.filter(signals)
        signals = self.mentor.filter(signals)
        signals = self.journaliste.filter(signals)
        signals = self.radar.filter(signals)
        signals = self.vigie.filter(signals)
        signals = self.equilibriste.filter(signals, self.broker.get_positions())
        signals = self.sentinelle.filter(signals, self.scanner.all)
        signals = self.professeur.filter(signals, self.broker.get_positions())
        signals = self.voyant.filter(signals)
        signals = self.juge.filter(signals, self.scanner.all, proposed)
        approved = self.risk.run(signals)
        self.open_and_tag(approved)
        self.snapshot()

    def open_and_tag(self, approved):
        """L'Exécuteur ouvre les trades ; on retient quel bot a trouvé chaque trade (classement du Comptable)."""
        before = {p["ticket"] for p in self.broker.get_positions()}
        self.executor.run(approved)
        if not approved:
            return
        owners = self.store.get_state("owners", {})
        by_sym = {a["symbol"]: a.get("bot", "Analyste") for a in approved}
        for p in self.broker.get_positions():
            if p["ticket"] not in before and p["symbol"] in by_sym:
                owners[str(p["ticket"])] = by_sym[p["symbol"]]
        self.store.set_state("owners", owners)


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
