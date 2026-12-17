"""Bots chercheurs supplémentaires. Chacun a SA méthode, et chaque idée passe ensuite par Risk.

    🔄 Rebond : achète un creux dans une tendance haussière (RSI qui remonte après être descendu bas)
    🌊 Vague  : entre au début d'une nouvelle vague (croisement EMA20 / EMA50 dans le sens de l'EMA200)
"""


class StrategyBot:
    name = "?"
    verb = "Je propose"

    def __init__(self, store, cfg):
        self.store, self.c = store, cfg["strategy"]
        self.enabled = (cfg.get(self.name.lower()) or {}).get("enabled", True)
        self.can_short = cfg.get("can_short", True)
        self.seen, self.quiet = {}, 0

    def signal(self, sym, side, price, atr, reason, tp_mult=None):
        k = 1 if side == "BUY" else -1
        return {"symbol": sym, "side": side, "entry": price, "atr": atr, "bot": self.name, "reason": reason,
                "sl": price - k * self.c["sl_atr"] * atr, "tp": price + k * (tp_mult or self.c["tp_atr"]) * atr}

    def analyse(self, sym, df):
        raise NotImplementedError

    def run(self, markets):
        if not self.enabled:
            return []
        out = []
        for sym, df in markets.items():
            if len(df) < 30:
                continue
            bar = str(df.iloc[-2]["time"])
            if self.seen.get(sym) == bar:
                continue
            self.seen[sym] = bar
            s = self.analyse(sym, df)
            if not s or (s["side"] == "SELL" and not self.can_short):
                continue
            self.store.log(self.name, f"Signal {s['side']} {sym} @ {s['entry']:.5g} — {s['reason']}")
            sens = "un ACHAT" if s["side"] == "BUY" else "une VENTE"
            s["chat_id"] = self.store.say(self.name, "Risk",
                                          f"{self.verb} {sens} sur {sym} à {s['entry']:.5g}. {s['reason']}. "
                                          f"Stop {s['sl']:.5g}, objectif {s['tp']:.5g}. Tu valides ?",
                                          kind="question", data={k: s[k] for k in ("symbol", "side", "entry", "sl", "tp")})
            out.append(s)
        return out


class ReboundBot(StrategyBot):
    name, verb = "Rebond", "Creux repéré :"

    def analyse(self, sym, df):
        prev, last = df.iloc[-3], df.iloc[-2]
        price, atr = float(last["close"]), float(last["atr"])
        if (last["ema_slow"] > last["ema_trend"] and price > last["ema_trend"]
                and prev["rsi"] < 35 <= last["rsi"] and price > last["open"]):
            return self.signal(sym, "BUY", price, atr, f"Tendance de fond haussière, le RSI remonte après un creux ({last['rsi']:.0f})", 2.5)
        if (last["ema_slow"] < last["ema_trend"] and price < last["ema_trend"]
                and prev["rsi"] > 65 >= last["rsi"] and price < last["open"]):
            return self.signal(sym, "SELL", price, atr, f"Tendance de fond baissière, le RSI redescend après un sommet ({last['rsi']:.0f})", 2.5)
        return None


class WaveBot(StrategyBot):
    name, verb = "Vague", "Nouvelle vague :"

    def analyse(self, sym, df):
        prev, last = df.iloc[-3], df.iloc[-2]
        price, atr, r = float(last["close"]), float(last["atr"]), float(last["rsi"])
        if (prev["ema_fast"] <= prev["ema_slow"] and last["ema_fast"] > last["ema_slow"]
                and price > last["ema_trend"] and 50 <= r <= 70):
            return self.signal(sym, "BUY", price, atr, f"L'EMA20 vient de passer au-dessus de l'EMA50, au-dessus de l'EMA200, RSI {r:.0f}")
        if (prev["ema_fast"] >= prev["ema_slow"] and last["ema_fast"] < last["ema_slow"]
                and price < last["ema_trend"] and 30 <= r <= 50):
            return self.signal(sym, "SELL", price, atr, f"L'EMA20 vient de passer sous l'EMA50, sous l'EMA200, RSI {r:.0f}")
        return None
