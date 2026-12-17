"""🍰 PAS GOURMAND : encaisse les gains au lieu d'attendre le dernier euro.

Il surveille chaque trade gagnant à chaque tour et le FERME (gain en poche) si :
  1. on est presque à l'objectif (85 % du chemin fait) : inutile de risquer pour les derniers euros ;
  2. on gagne déjà bien (au moins 0,8 fois la mise risquée) et le marché montre des signes de retournement
     (le prix repasse de l'autre côté de sa moyenne rapide, ou l'élan RSI faiblit) ;
  3. le trade avait bien monté puis a déjà rendu 40 % de son meilleur gain, tout en restant gagnant.
Un trade perdant n'est jamais fermé par lui : ça, c'est le rôle du stop.
"""


class HumbleBot:
    name = "Pas gourmand"

    def __init__(self, broker, store, cfg):
        h = cfg.get("pas_gourmand") or {}
        self.broker, self.store = broker, store
        self.enabled = h.get("enabled", True) and hasattr(broker, "close_position")
        self.near = float(h.get("near_target", 0.85))
        self.min_r = float(h.get("min_gain_r", 0.8))
        self.giveback = float(h.get("giveback", 0.4))

    def run(self, positions, markets):
        if not self.enabled or not positions:
            return
        risk0 = self.store.get_state("risk0", {}) or {}
        peak = self.store.get_state("peak_r", {}) or {}
        alive = {str(p["ticket"]) for p in positions}
        peak = {k: v for k, v in peak.items() if k in alive}
        for p in positions:
            t, k = str(p["ticket"]), 1 if p["side"] == "BUY" else -1
            R = risk0.get(t) or (abs(p["entry"] - p["sl"]) if p.get("sl") else None)
            if not R or not p.get("profit") or p["profit"] <= 0:
                continue
            gain_r = k * (p["price"] - p["entry"]) / R
            peak[t] = max(peak.get(t, 0), gain_r)
            why = None
            if p.get("tp"):
                total = abs(p["tp"] - p["entry"])
                if total and k * (p["price"] - p["entry"]) / total >= self.near:
                    why = f"presque à l'objectif ({k * (p['price'] - p['entry']) / total * 100:.0f} % du chemin)"
            if not why and gain_r >= self.min_r:
                df = markets.get(p["symbol"])
                if df is not None and len(df) > 3:
                    last, prev = df.iloc[-2], df.iloc[-3]
                    if k * (float(last["close"]) - float(last["ema_fast"])) < 0:
                        why = "le prix repasse sous sa moyenne rapide : ça risque de redescendre"
                    elif (k > 0 and last["rsi"] < prev["rsi"] - 5) or (k < 0 and last["rsi"] > prev["rsi"] + 5):
                        why = "l'élan faiblit nettement"
            if not why and peak[t] >= 1.0 and gain_r <= peak[t] * (1 - self.giveback):
                why = f"le gain est redescendu de {peak[t]:.1f} R à {gain_r:.1f} R : on garde ce qui reste"
            if not why:
                continue
            ok, msg = self.broker.close_position(p["ticket"], "pas gourmand")
            if ok:
                peak.pop(t, None)
                self.store.log(self.name, f"{p['symbol']} fermé avec {p['profit']:+.2f} : {why}")
                cid = self.store.say(self.name, "Équipe", f"🍰 J'encaisse {p['symbol']} : {p['profit']:+.2f} en poche. Raison : {why}. "
                                     "Pas besoin d'être gourmand.", kind="win", data={"pnl": p["profit"], "symbol": p["symbol"]})
                self.store.react(cid, "Économe", "🐷")
            else:
                self.store.log(self.name, f"Fermeture de {p['symbol']} impossible : {msg}", "warn")
        self.store.set_state("peak_r", peak)
