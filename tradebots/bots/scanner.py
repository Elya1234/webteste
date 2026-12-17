"""BOT 1 — SCANNER : parcourt tous les marchés et classe les plus intéressants."""
from indicators import enrich


class ScannerBot:
    name = "Scanner"

    def __init__(self, broker, store, cfg):
        self.broker, self.store, self.cfg = broker, store, cfg
        self.last_top = None
        self.all = {}  # tous les marchés du dernier tour (pour le Chasseur)

    def run(self):
        rows, data = [], {}
        for sym in self.cfg["symbols"]:
            try:
                df = self.broker.get_bars(sym, self.cfg["timeframe"], self.cfg["scanner"]["bars"])
            except Exception as e:  # symbole absent chez le broker, etc.
                self.store.log(self.name, f"{sym} ignoré : {e}", "warn")
                continue
            if df is None or len(df) < self.cfg["strategy"]["ema_trend"] + 5:
                self.store.log(self.name, f"{sym} : pas assez d'historique (vérifie le nom du symbole)", "warn")
                continue
            df = enrich(df, self.cfg["strategy"])
            last = df.iloc[-2]  # dernière bougie CLÔTURÉE
            atr = last["atr"]
            trend = (last["ema_fast"] - last["ema_slow"]) / atr if atr else 0
            above = last["close"] > last["ema_trend"]
            # score : tendance nette + alignement avec la tendance de fond
            score = abs(trend) * (1.5 if (trend > 0) == above else 0.5)
            rows.append({"symbol": sym, "price": round(float(last["close"]), 5),
                         "atr_pct": round(float(atr / last["close"] * 100), 3),
                         "trend": round(float(trend), 2), "rsi": round(float(last["rsi"]), 1),
                         "direction": "haussier" if trend > 0 else "baissier",
                         "score": round(float(score), 2)})
            data[sym] = df
        self.all = data
        rows.sort(key=lambda r: r["score"], reverse=True)
        self.store.save_scan(rows)
        top = rows[: self.cfg["scanner"]["top_n"]]
        if top:
            self.store.log(self.name, "Top marchés : " + ", ".join(f"{r['symbol']} ({r['score']})" for r in top))
            names = sorted(r["symbol"] for r in top)
            if names != self.last_top:  # on ne prévient l'Analyste que si le classement change
                self.last_top = names
                best = top[0]
                self.store.say(self.name, "Analyste",
                               f"J'ai passé {len(rows)} marchés au crible. Regarde en priorité : "
                               + ", ".join(f"{r['symbol']} ({r['direction']})" for r in top)
                               + f". Le plus net : {best['symbol']}, score {best['score']}.",
                               kind="info", data={"top": top})
        return {r["symbol"]: data[r["symbol"]] for r in top}
