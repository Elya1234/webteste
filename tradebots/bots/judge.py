"""⚖️ JUGE et 🧾 CONTRÔLEUR : le dernier mot avant d'entrer, et la vérification après.

⚖️ Juge : chaque idée de trade qui a passé tous les autres contrôles reçoit une NOTE sur 10.
   +2  la grande tendance (1 heure) va dans le même sens           (vu par le Voyant 🔮)
   +2  la méthode a gagné récemment sur ce marché                   (vu par le Voyant 🔮)
   +2  au moins deux bots chercheurs sont d'accord en même temps
   +1  la méthode du bot est positive à l'entraînement              (vu par l'Entraîneur 🏋️)
   +1  le RSI n'est pas à un extrême (on n'achète pas au sommet)
   +1  le prix est déjà reparti dans le bon sens
   +1  la volatilité est normale (ni endormie, ni folle)
   Il faut au moins 6/10 pour passer. Sinon : refusé, avec le détail.
🧾 Contrôleur : après chaque tour, il vérifie chez le broker que CHAQUE trade a bien son stop et son objectif.
   S'il en manque un, il le remet tout de suite ; s'il n'y arrive pas, il prévient en alerte rouge.
"""


class JudgeBot:
    name = "Juge"

    def __init__(self, store, cfg):
        j = cfg.get("juge") or {}
        self.store, self.enabled, self.min = store, j.get("enabled", True), int(j.get("min_score", 6))

    def score(self, s, markets, votes):
        pts, notes, k = 0, [], 1 if s["side"] == "BUY" else -1
        def add(ok, n, txt):
            nonlocal pts
            if ok:
                pts += n
            notes.append(("✅" if ok else "❌") + " " + txt)
        add(s.get("v_big") is True, 2, "grande tendance")
        n, total = s.get("v_past") or (0, 0)
        add(n >= 3 and total > 0, 2, "gagne sur ce marché")
        add(votes.get((s["symbol"], s["side"]), 0) >= 2, 2, "plusieurs bots d'accord")
        tr = ((self.store.get_state("training") or {}).get("bots") or {}).get(s.get("bot", "Analyste"))
        add(bool(tr) and tr.get("total_r", 0) > 0, 1, "méthode positive à l'entraînement")
        df = markets.get(s["symbol"])
        if df is not None and len(df) > 60:
            last = df.iloc[-2]
            rsi, atr = float(last["rsi"]), float(last["atr"])
            add(rsi < 70 if k > 0 else rsi > 30, 1, "pas au sommet/creux")
            add(k * (float(last["close"]) - float(last["ema_fast"])) > 0, 1, "prix reparti dans le bon sens")
            avg = float(df["atr"].iloc[-52:-2].mean()) or atr
            add(0.5 <= atr / avg <= 2.0, 1, "volatilité normale")
        return pts, notes

    def filter(self, signals, markets, all_signals):
        if not self.enabled:
            return signals
        votes = {}
        for x in all_signals:
            key = (x["symbol"], x["side"])
            votes[key] = votes.get(key, 0) + 1
        out = []
        for s in signals:
            pts, notes = self.score(s, markets, votes)
            s["score"] = pts
            s["big3"] = all(n.startswith("✅") for n in notes[:3])  # tendance + gagne ici + plusieurs bots d'accord
            ok = pts >= self.min
            self.store.react(s.get("chat_id"), self.name, "⚖️")
            self.store.say(self.name, "Risk" if ok else s.get("bot", "Analyste"),
                           f"{s['symbol']} : note {pts}/10 → {'accepté' if ok else 'refusé (il faut ' + str(self.min) + ')'}. " + " · ".join(notes),
                           kind="approve" if ok else "veto", reply_to=s.get("chat_id"))
            if ok:
                out.append(s)
            else:
                self.store.add_signal(s, 0, "rejeté", f"note du Juge {pts}/10")
        return out


class ControllerBot:
    name = "Contrôleur"

    def __init__(self, broker, store, cfg):
        self.broker, self.store, self.cfg = broker, store, cfg
        self.alerted = set()

    def run(self, positions, markets):
        for p in positions:
            if p.get("sl") and p.get("tp"):
                continue
            t = str(p["ticket"])
            df = markets.get(p["symbol"])
            atr = float(df.iloc[-2]["atr"]) if df is not None else abs(p["entry"]) * 0.004
            k = 1 if p["side"] == "BUY" else -1
            sl = p["sl"] or p["entry"] - k * self.cfg["strategy"]["sl_atr"] * atr
            tp = p["tp"] or p["entry"] + k * self.cfg["strategy"]["tp_atr"] * atr
            ok, msg = self.broker.modify_sl(p["ticket"], sl, tp) if hasattr(self.broker, "modify_sl") else (False, "non pris en charge")
            if ok:
                self.store.say(self.name, "Équipe", f"🧾 {p['symbol']} n'avait pas toutes ses protections : je les ai remises (stop {sl:.5g}, objectif {tp:.5g}).", kind="alert")
            elif t not in self.alerted:
                self.alerted.add(t)
                self.store.say(self.name, "Toi", f"🚨 {p['symbol']} n'a pas de stop ou d'objectif et je n'arrive pas à les poser ({msg}). "
                               "Ouvre MetaTrader et vérifie ce trade.", kind="alert")
