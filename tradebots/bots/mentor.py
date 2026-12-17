"""🧑‍🏫 MENTOR : le coach des bots. Chaque soir il relit tous les trades et applique les leçons :
    - il compare le gain moyen et la perte moyenne (on doit gagner plus quand on gagne que perdre quand on perd) ;
    - il repère les marchés qui font perdre et les met en pause quelques jours ;
    - il repère les heures qui font perdre ;
    - il donne un conseil clair à toute l'équipe et à toi.
"""
import time


class MentorBot:
    name = "Mentor"

    def __init__(self, store, cfg):
        m = cfg.get("mentor") or {}
        self.store, self.enabled = store, m.get("enabled", True)
        self.at = m.get("review_at", "21:30")
        self.min_trades, self.pause_days = int(m.get("min_trades_market", 8)), float(m.get("market_pause_days", 3))

    def paused_markets(self):
        p = self.store.get_state("mentor_paused", {}) or {}
        now = time.time()
        return {k: v for k, v in p.items() if v > now}

    def filter(self, signals):
        if not self.enabled:
            return signals
        paused, out = self.paused_markets(), []
        for s in signals:
            if s["symbol"] in paused:
                self.store.add_signal(s, 0, "rejeté", "marché en pause par le Mentor (il fait perdre en ce moment)")
                self.store.react(s.get("chat_id"), self.name, "🧑‍🏫")
            else:
                out.append(s)
        return out

    def run(self):
        if not self.enabled:
            return
        today = time.strftime("%Y-%m-%d")
        if time.strftime("%H:%M") < self.at or self.store.get_state("mentor_day") == today:
            return
        self.store.set_state("mentor_day", today)
        trades = self.store.recent_trades(300)
        if len(trades) < 5:
            self.store.say(self.name, "Toi", "🧑‍🏫 Pas encore assez de trades pour juger l'équipe (il en faut au moins 5). "
                           "Patience : on juge une méthode sur des dizaines de trades.", kind="info")
            return
        wins = [t["pnl"] for t in trades if t["pnl"] > 0]
        losses = [-t["pnl"] for t in trades if t["pnl"] < 0]
        avg_w = sum(wins) / len(wins) if wins else 0
        avg_l = sum(losses) / len(losses) if losses else 0
        tips = []
        if avg_l and avg_w < avg_l:
            tips.append(f"⚠️ on gagne en moyenne {avg_w:.0f} mais on perd {avg_l:.0f} : les gains doivent être plus grands que les pertes. "
                        "Le Gardien 🔒 doit laisser courir les gains.")
        elif avg_l:
            tips.append(f"✅ gain moyen {avg_w:.0f} pour une perte moyenne {avg_l:.0f} : bon rapport, on continue.")
        # marchés qui font perdre
        by = {}
        for t in trades:
            b = by.setdefault(t["symbol"], [0, 0, 0.0])
            b[0] += 1
            b[1] += t["pnl"] > 0
            b[2] += t["pnl"]
        paused = self.store.get_state("mentor_paused", {}) or {}
        for sym, (n, w, pnl) in by.items():
            if n >= self.min_trades and pnl < 0 and w / n < 0.4:
                paused[sym] = time.time() + self.pause_days * 86400
                tips.append(f"⏸️ {sym} : {n} trades, seulement {w} gagnants ({pnl:+.0f}). Je le mets en pause {self.pause_days:.0f} jours.")
        self.store.set_state("mentor_paused", paused)
        best = max(by.items(), key=lambda x: x[1][2])
        if best[1][2] > 0:
            tips.append(f"⭐ meilleur marché : {best[0]} ({best[1][2]:+.0f} sur {best[1][0]} trades).")
        # heures qui font perdre
        hours = {}
        for t in trades:
            if t.get("ts_open"):
                h = time.localtime(t["ts_open"]).tm_hour
                hours[h] = hours.get(h, 0) + t["pnl"]
        if hours:
            h, v = min(hours.items(), key=lambda x: x[1])
            if v < 0:
                tips.append(f"🕐 c'est vers {h} h que l'équipe perd le plus ({v:+.0f}).")
        self.store.say(self.name, "Toi", "🧑‍🏫 Bilan du coach : " + " ".join(tips), kind="info")
