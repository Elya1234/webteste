"""BOT 3 — RISK MANAGER : a le droit de veto. Calcule la taille de position et bloque si danger."""
import math
import time


class RiskBot:
    name = "Risk"

    def __init__(self, broker, store, cfg):
        self.broker, self.store, self.cfg = broker, store, cfg["risk"]

    def daily_check(self, account):
        """Mémorise l'équité du début de journée et met l'équipe en pause si la perte max est atteinte."""
        today = time.strftime("%Y-%m-%d")
        day = self.store.get_state("day")
        if not day or day["date"] != today:
            day = {"date": today, "start_equity": account["equity"]}
            self.store.set_state("day", day)
            if self.store.get_control("daily_stop"):
                self.store.set_control("daily_stop", False)
                self.store.set_control("paused", False)
                self.store.log(self.name, "Nouvelle journée : pause automatique levée.")
                self.store.say(self.name, "Équipe", "Nouvelle journée : je lève la pause automatique. On reprend prudemment.")
        loss_pct = (day["start_equity"] - account["equity"]) / day["start_equity"] * 100
        if loss_pct >= self.cfg["max_daily_loss_pct"] and not self.store.get_control("daily_stop"):
            self.store.set_control("paused", True)
            self.store.set_control("daily_stop", True)
            self.store.log(self.name, f"Perte du jour {loss_pct:.2f}% ≥ limite : PAUSE jusqu'à demain.", "error")
            self.store.say(self.name, "Équipe",
                           f"Stop ! La perte du jour atteint {loss_pct:.2f} % (limite {self.cfg['max_daily_loss_pct']} %). "
                           "Plus aucun nouveau trade jusqu'à demain, les positions gardent leurs SL/TP.", kind="alert")
        return loss_pct

    saver = None  # 🐷 Économe : décide combien on met en jeu

    def money_at_risk(self, equity):
        return self.saver.risk_money(equity, self.cfg["risk_per_trade_pct"]) if self.saver else equity * self.cfg["risk_per_trade_pct"] / 100

    def size(self, signal, info, equity):
        sl_dist = abs(signal["entry"] - signal["sl"])
        if sl_dist <= 0 or not info["tick_size"] or not info["tick_value"]:
            return 0
        loss_per_lot = sl_dist / info["tick_size"] * info["tick_value"]
        risk_money = self.money_at_risk(equity)
        step = info["volume_step"]
        vol = math.floor(risk_money / loss_per_lot / step) * step
        vol = min(vol, info["volume_max"])
        if vol < info["volume_min"]:
            # 💶 petit compte (ex. 50 €) : la plus petite taille possible chez le broker, SEULEMENT si la perte
            # au stop reste sous le plafond « petit compte » (3 % par défaut). Sinon, on ne trade pas ce marché.
            cap = float(self.cfg.get("small_account_max_pct", 3.0))
            if loss_per_lot * info["volume_min"] <= equity * cap / 100:
                return info["volume_min"]
            return 0
        return round(vol, 8)

    def run(self, signals):
        approved = []
        if not signals:
            return approved
        account = self.broker.get_account()
        positions = self.broker.get_positions()
        open_syms = {p["symbol"] for p in positions}
        for s in signals:
            def reject(why):
                self.store.add_signal(s, 0, "rejeté", why)
                self.store.log(self.name, f"Veto sur {s['symbol']} : {why}", "warn")
                self.store.react(s.get("chat_id"), self.name, "✋")
                self.store.say(self.name, s.get("bot", "Analyste"), f"Veto sur {s['symbol']} : {why}. On laisse passer celui-là.",
                               kind="veto", reply_to=s.get("chat_id"))

            if self.store.get_control("paused"):
                reject("équipe en pause"); continue
            if len(positions) + len(approved) >= self.cfg["max_open_positions"]:
                reject("nombre max de positions atteint"); continue
            if self.cfg["one_position_per_symbol"] and (s["symbol"] in open_syms or s["symbol"] in {a["symbol"] for a in approved}):
                reject("position déjà ouverte sur ce marché"); continue
            info = self.broker.get_symbol_info(s["symbol"])
            if info is None:
                reject("infos symbole indisponibles"); continue
            if info["spread"] > self.cfg["max_spread_atr_ratio"] * s["atr"]:
                reject(f"spread trop large ({info['spread']:.5g})"); continue
            if info.get("stops_level") and abs(s["entry"] - s["sl"]) < info["stops_level"]:
                reject("stop trop proche (règle du broker)"); continue
            vol = self.size(s, info, account["equity"])
            if vol <= 0:
                reject("compte trop petit pour ce marché : même la plus petite taille risquerait trop"); continue
            s["volume"] = vol
            approved.append(s)
            risk_money = self.money_at_risk(account["equity"])
            self.store.log(self.name, f"OK {s['symbol']} : {vol} {info.get('unit', 'lot(s)')}, risque max ≈ {risk_money:.2f}")
            self.store.react(s.get("chat_id"), self.name, "👍")
            s["risk_chat_id"] = self.store.say(
                self.name, "Exécuteur",
                f"Validé : {vol} {info.get('unit', 'lot(s)')} sur {s['symbol']}, risque max ≈ {risk_money:.2f} "
                f"({risk_money / account['equity'] * 100:.2f} % du compte, montant fixé par l'Économe 🐷). Exécuteur, à toi.",
                kind="approve", reply_to=s.get("chat_id"))
        return approved
