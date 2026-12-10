"""BOT 4 — EXÉCUTEUR : envoie les ordres validés au broker et confirme."""


class ExecutorBot:
    name = "Exécuteur"

    def __init__(self, broker, store):
        self.broker, self.store = broker, store

    def run(self, approved):
        for s in approved:
            try:
                ok, msg = self.broker.place_order(s["symbol"], s["side"], s["volume"], s["sl"], s["tp"],
                                                  comment="tradebots")
            except Exception as e:
                ok, msg = False, str(e)
            self.store.add_signal(s, s["volume"], "exécuté" if ok else "échec", msg if not ok else s["reason"])
            self.store.log(self.name, f"{s['side']} {s['volume']} {s['symbol']} → {msg}", "info" if ok else "error")
            self.store.react(s.get("risk_chat_id"), self.name, "⚡" if ok else "⚠️")
            if ok:
                cid = self.store.say(self.name, "Équipe", f"C'est parti : {s['symbol']} ouvert — {msg}. SL et TP posés chez le broker.",
                                     kind="order", reply_to=s.get("risk_chat_id"))
                self.store.react(cid, "Coordinateur", "👀")
                self.store.react(cid, "Analyste", "🤞")
            else:
                self.store.say(self.name, "Coordinateur", f"Le broker a refusé {s['symbol']} : {msg}",
                               kind="alert", reply_to=s.get("risk_chat_id"))
