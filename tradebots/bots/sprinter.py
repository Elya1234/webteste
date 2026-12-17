"""BOT 7 — RAPIDE : même méthode que l'Analyste (repli dans la tendance), mais sur des bougies plus courtes
(5 minutes par défaut) pour attraper plus d'occasions dans la journée. Il ne trade que dans le sens
de la tendance de fond vue par le Scanner (bougies 15 min), pour rester prudent."""
from indicators import enrich

from .analyst import AnalystBot


class SprinterBot(AnalystBot):
    name = "Rapide"

    def __init__(self, broker, store, cfg):
        super().__init__(store, cfg)
        r = cfg.get("sprinter") or {}
        self.broker, self.enabled = broker, r.get("enabled", True)
        self.tf, self.bars = r.get("timeframe", "M5"), int(r.get("bars", 300))
        self.full = cfg["strategy"]

    def run(self, candidates):
        if not self.enabled:
            return []
        signals = []
        for sym, big in candidates.items():
            try:
                df = self.broker.get_bars(sym, self.tf, self.bars)
            except Exception:
                continue
            if df is None or len(df) < self.full["ema_trend"] + 5:
                continue
            df = enrich(df, self.full)
            bar = str(df.iloc[-2]["time"])
            if self.seen.get(sym) == bar:
                continue
            self.seen[sym] = bar
            s = self.analyse(sym, df)
            if not s:
                continue
            b = big.iloc[-2]
            if (s["side"] == "BUY") != (b["ema_fast"] > b["ema_slow"]):
                continue  # contre la tendance de fond : on s'abstient
            s["bot"] = self.name
            s["reason"] = f"[{self.tf}] " + s["reason"]
            self.store.log(self.name, f"Signal {s['side']} {sym} @ {s['entry']:.5g} — {s['reason']}")
            sens = "un ACHAT" if s["side"] == "BUY" else "une VENTE"
            s["chat_id"] = self.store.say(self.name, "Risk",
                                          f"Occasion rapide sur {sym} : {sens} à {s['entry']:.5g}. {s['reason']}. "
                                          f"Stop {s['sl']:.5g}, objectif {s['tp']:.5g}. Tu valides ?",
                                          kind="question", data={k: s[k] for k in ("symbol", "side", "entry", "sl", "tp")})
            signals.append(s)
        return signals
