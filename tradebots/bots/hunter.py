"""BOT 6 — CHASSEUR : guette les cassures (breakouts) sur TOUS les marchés, pas seulement le top 4.

ACHAT : la dernière bougie clôturée casse le plus haut des 20 bougies d'avant,
        dans une tendance haussière (EMA20 > EMA50), avec une volatilité qui se réveille
        (ATR au-dessus de sa moyenne) et un RSI qui n'est pas déjà épuisé.
VENTE : l'inverse exact.
"""


class HunterBot:
    name = "Chasseur"

    def __init__(self, store, cfg):
        self.store, self.cfg = store, cfg["strategy"]
        h = cfg.get("hunter") or {}
        self.lookback = int(h.get("lookback", 20))
        self.enabled = h.get("enabled", True)
        self.can_short = cfg.get("can_short", True)
        self.seen, self.quiet = {}, 0

    def analyse(self, symbol, df):
        c, n = self.cfg, self.lookback
        if len(df) < n + 25:
            return None
        last = df.iloc[-2]
        window = df.iloc[-2 - n:-2]
        price, atr, r = float(last["close"]), float(last["atr"]), float(last["rsi"])
        awake = atr > float(df["atr"].iloc[-22:-2].mean())
        if (awake and price > float(window["high"].max()) and last["ema_fast"] > last["ema_slow"]
                and price > last["open"] and 55 <= r <= 75):
            return {"symbol": symbol, "side": "BUY", "entry": price, "atr": atr, "bot": self.name,
                    "sl": price - c["sl_atr"] * atr, "tp": price + c["tp_atr"] * atr,
                    "reason": f"Cassure du plus haut des {n} dernières bougies, volatilité qui se réveille, RSI {r:.0f}"}
        if (self.can_short and awake and price < float(window["low"].min()) and last["ema_fast"] < last["ema_slow"]
                and price < last["open"] and 25 <= r <= 45):
            return {"symbol": symbol, "side": "SELL", "entry": price, "atr": atr, "bot": self.name,
                    "sl": price + c["sl_atr"] * atr, "tp": price - c["tp_atr"] * atr,
                    "reason": f"Cassure du plus bas des {n} dernières bougies, volatilité qui se réveille, RSI {r:.0f}"}
        return None

    def run(self, markets):
        if not self.enabled:
            return []
        signals = []
        for sym, df in markets.items():
            bar = str(df.iloc[-2]["time"])
            if self.seen.get(sym) == bar:
                continue
            self.seen[sym] = bar
            s = self.analyse(sym, df)
            if s:
                self.store.log(self.name, f"Cassure {s['side']} {sym} @ {s['entry']:.5g} — {s['reason']}")
                sens = "un ACHAT" if s["side"] == "BUY" else "une VENTE"
                s["chat_id"] = self.store.say(self.name, "Risk",
                                              f"Cassure sur {sym} ! Je propose {sens} à {s['entry']:.5g}. {s['reason']}. "
                                              f"Stop {s['sl']:.5g}, objectif {s['tp']:.5g}. Tu valides ?",
                                              kind="question", data={k: s[k] for k in ("symbol", "side", "entry", "sl", "tp")})
                signals.append(s)
        if signals:
            self.quiet = 0
        else:
            self.quiet += 1
            if markets and self.quiet % 30 == 1:
                self.store.say(self.name, "Équipe", f"Je surveille les {len(markets)} marchés pour une cassure. Rien de franc pour l'instant.")
        return signals
