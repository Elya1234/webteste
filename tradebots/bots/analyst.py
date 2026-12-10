"""BOT 2 — ANALYSTE : cherche un signal d'entrée précis sur les marchés retenus par le Scanner.

Stratégie « pullback dans la tendance » :
  ACHAT : EMA20 > EMA50 > EMA200 (tendance haussière propre)
          + la bougie précédente est revenue toucher l'EMA20 (repli)
          + la dernière bougie clôture au-dessus de l'EMA20, en hausse (reprise)
          + RSI entre 50 et 70 (élan sans surachat)
  VENTE : l'inverse exact.
  Stop loss et take profit calculés avec l'ATR (volatilité).
"""


class AnalystBot:
    name = "Analyste"

    def __init__(self, store, cfg):
        self.store, self.cfg = store, cfg["strategy"]
        self.seen = {}  # évite de traiter deux fois la même bougie
        self.quiet = 0  # tours sans signal (pour ne pas encombrer la discussion)
        self.can_short = cfg.get("can_short", True)  # False en crypto spot : uniquement des achats

    def analyse(self, symbol, df):
        c = self.cfg
        prev, last = df.iloc[-3], df.iloc[-2]  # uniquement des bougies clôturées
        price, atr, r = float(last["close"]), float(last["atr"]), float(last["rsi"])
        up = last["ema_fast"] > last["ema_slow"] > last["ema_trend"]
        dn = last["ema_fast"] < last["ema_slow"] < last["ema_trend"]

        if (up and min(prev["low"], last["low"]) <= last["ema_fast"] and price > last["ema_fast"]
                and price > last["open"] and c["rsi_buy_min"] <= r <= c["rsi_buy_max"]):
            return {"symbol": symbol, "side": "BUY", "entry": price,
                    "sl": price - c["sl_atr"] * atr, "tp": price + c["tp_atr"] * atr, "atr": atr,
                    "reason": f"Tendance haussière, repli sur EMA{c['ema_fast']} puis reprise, RSI {r:.0f}"}
        if (self.can_short and dn and max(prev["high"], last["high"]) >= last["ema_fast"] and price < last["ema_fast"]
                and price < last["open"] and c["rsi_sell_min"] <= r <= c["rsi_sell_max"]):
            return {"symbol": symbol, "side": "SELL", "entry": price,
                    "sl": price + c["sl_atr"] * atr, "tp": price - c["tp_atr"] * atr, "atr": atr,
                    "reason": f"Tendance baissière, rebond sur EMA{c['ema_fast']} puis rechute, RSI {r:.0f}"}
        return None

    def run(self, candidates):
        signals = []
        for sym, df in candidates.items():
            bar_time = str(df.iloc[-2]["time"])
            if self.seen.get(sym) == bar_time:
                continue
            self.seen[sym] = bar_time
            s = self.analyse(sym, df)
            if s:
                self.store.log(self.name, f"Signal {s['side']} {sym} @ {s['entry']:.5g} — {s['reason']}")
                sens = "un ACHAT" if s["side"] == "BUY" else "une VENTE"
                s["chat_id"] = self.store.say(
                    self.name, "Risk",
                    f"Je propose {sens} sur {sym} à {s['entry']:.5g}. {s['reason']}. "
                    f"Stop {s['sl']:.5g}, objectif {s['tp']:.5g}. Tu valides ?",
                    kind="question", data={k: s[k] for k in ("symbol", "side", "entry", "sl", "tp")})
                signals.append(s)
        if not signals:
            self.store.log(self.name, "Aucun signal propre ce tour-ci, on attend.")
            self.quiet += 1
            if candidates and self.quiet % 20 == 1:
                self.store.say(self.name, "Scanner",
                               f"J'ai regardé {', '.join(candidates)} : pas d'entrée propre pour l'instant "
                               "(il me faut un repli sur l'EMA20 puis une reprise). Je reste à l'affût.")
        else:
            self.quiet = 0
        return signals
