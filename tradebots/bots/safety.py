"""Bots de sécurité : ils ne cherchent pas de trades, ils protègent le capital.

    🔒 Gardien  : dès qu'un trade gagne autant que ce qu'il risquait, il remonte le stop au prix d'entrée
                  (le trade ne peut plus perdre), puis il suit le prix pour garder une partie du gain.
    🌙 Veilleur : bloque les nouvelles entrées aux heures pièges (nuit, week-end, vendredi soir).
    🧘 Coach    : après plusieurs pertes d'affilée, impose une pause pour ne pas s'acharner.
    📒 Comptable: fait le bilan du jour et le classement des bots chercheurs.
"""
import time


class GuardianBot:
    name = "Gardien"

    def __init__(self, broker, store, cfg):
        g = cfg.get("guardian") or {}
        self.broker, self.store = broker, store
        self.enabled = g.get("enabled", True) and hasattr(broker, "modify_sl")
        self.be_at, self.trail_at = float(g.get("breakeven_at_r", 1.0)), float(g.get("trail_at_r", 1.5))
        self.failed = set()

    def run(self, positions):
        if not self.enabled:
            return
        risk0 = self.store.get_state("risk0", {})
        alive = {str(p["ticket"]) for p in positions}
        risk0 = {k: v for k, v in risk0.items() if k in alive}
        for p in positions:
            t = str(p["ticket"])
            if t not in risk0 and p["sl"]:
                risk0[t] = abs(p["entry"] - p["sl"])
            R = risk0.get(t)
            if not R or not p["sl"] or t in self.failed:
                continue
            k = 1 if p["side"] == "BUY" else -1
            gain = k * (p["price"] - p["entry"])
            new = None
            if gain >= self.trail_at * R:
                new = p["price"] - k * R  # suit le prix à 1 R de distance
            elif gain >= self.be_at * R:
                new = p["entry"] + k * 0.1 * R  # au prix d'entrée (+ un petit peu pour couvrir les frais)
            if new is None or k * (new - p["sl"]) <= 0.05 * R:
                continue
            ok, msg = self.broker.modify_sl(p["ticket"], new, p["tp"])
            if ok:
                locked = "le trade ne peut plus perdre" if k * (new - p["entry"]) <= 0.2 * R else "une partie du gain est garantie"
                self.store.log(self.name, f"Stop de {p['symbol']} remonté à {new:.5g}")
                self.store.say(self.name, "Équipe", f"🔒 {p['symbol']} : j'ai remonté le stop à {new:.5g}, {locked}.", kind="info")
            else:
                self.failed.add(t)
                self.store.log(self.name, f"Impossible de déplacer le stop de {p['symbol']} : {msg}", "warn")
        self.store.set_state("risk0", risk0)


class NightWatchBot:
    name = "Veilleur"

    def __init__(self, store, cfg):
        w = cfg.get("veilleur") or {}
        self.store, self.enabled = store, w.get("enabled", True)
        self.quiet_from, self.quiet_to = w.get("quiet_from", "22:30"), w.get("quiet_to", "01:30")
        self.friday_stop = w.get("friday_stop", "20:00")
        self.crypto = tuple(w.get("always_open", ("BTC", "ETH")))
        self.told = None

    def why_closed(self, symbol):
        now = time.localtime()
        hm = time.strftime("%H:%M", now)
        if symbol.upper().startswith(self.crypto):
            return None
        if now.tm_wday >= 5:
            return "c'est le week-end"
        if now.tm_wday == 4 and hm >= self.friday_stop:
            return "vendredi soir, on ne laisse pas de trade ouvert tout le week-end"
        a, b = self.quiet_from, self.quiet_to
        if (a <= hm or hm < b) if a > b else (a <= hm < b):
            return f"heure piège ({a}–{b}) : peu d'échanges et écarts de prix plus larges"
        return None

    def filter(self, signals):
        if not self.enabled:
            return signals
        out = []
        for s in signals:
            why = self.why_closed(s["symbol"])
            if not why:
                out.append(s)
                continue
            self.store.add_signal(s, 0, "rejeté", why)
            self.store.react(s.get("chat_id"), self.name, "🌙")
            if self.told != why:
                self.told = why
                self.store.say(self.name, s.get("bot", "Analyste"), f"Pas maintenant pour {s['symbol']} : {why}. "
                               "Je bloque les nouvelles entrées jusqu'à la bonne heure.", kind="veto", reply_to=s.get("chat_id"))
        return out


class CoachBot:
    name = "Coach"

    def __init__(self, store, cfg):
        c = cfg.get("coach") or {}
        self.store, self.enabled = store, c.get("enabled", True)
        self.max_losses, self.minutes = int(c.get("max_losses_in_a_row", 3)), int(c.get("pause_minutes", 90))

    def blocked(self):
        if not self.enabled:
            return False
        until = self.store.get_state("coach_until", 0) or 0
        if time.time() < until:
            return True
        last = self.store.recent_trades(self.max_losses)
        if len(last) == self.max_losses and all(t["pnl"] < 0 for t in last):
            seen = self.store.get_state("coach_seen")
            if seen != last[0]["id"]:  # nouvelle série de pertes
                self.store.set_state("coach_seen", last[0]["id"])
                self.store.set_state("coach_until", time.time() + self.minutes * 60)
                self.store.log(self.name, f"{self.max_losses} pertes d'affilée : pause de {self.minutes} min", "warn")
                self.store.say(self.name, "Équipe", f"🧘 {self.max_losses} pertes d'affilée. On souffle {self.minutes} minutes : "
                               "pas de nouvelle entrée, les trades ouverts gardent leur protection. On ne s'acharne jamais.", kind="alert")
                return True
        return False


class AccountantBot:
    name = "Comptable"

    def __init__(self, store, cfg):
        a = cfg.get("comptable") or {}
        self.store, self.at = store, a.get("report_at", "22:00")

    def run(self, account):
        today = time.strftime("%Y-%m-%d")
        if time.strftime("%H:%M") < self.at or self.store.get_state("report_day") == today:
            return
        self.store.set_state("report_day", today)
        day = self.store.get_state("day") or {}
        start = day.get("start_equity") or account["equity"]
        pnl = account["equity"] - start
        since = time.mktime(time.strptime(today, "%Y-%m-%d"))
        trades = [t for t in self.store.recent_trades(200) if (t["ts_close"] or 0) >= since]
        wins = sum(t["pnl"] > 0 for t in trades)
        by = {}
        for t in trades:
            b = t.get("bot") or "Analyste"
            by[b] = by.get(b, 0) + t["pnl"]
        best = max(by.items(), key=lambda x: x[1]) if by else None
        msg = (f"📒 Bilan du jour : {pnl:+.2f} {account.get('currency', '')} ({pnl / start * 100:+.2f} %). "
               f"{len(trades)} trade(s) terminé(s), {wins} gagnant(s).")
        if best:
            msg += f" Meilleur chercheur : {best[0]} ({best[1]:+.2f})."
        if not trades:
            msg += " Journée calme : les bots n'ont pas trouvé d'entrée assez propre, c'est aussi ça la prudence."
        self.store.say(self.name, "Toi", msg, kind="win" if pnl >= 0 else "loss")
