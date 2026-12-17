"""🐷 Économe et 🔮 Voyant.

🐷 Économe : protège ton capital de départ et fait surtout jouer les GAINS.
   - Ton capital de départ est « protégé » : on n'en met en jeu qu'une toute petite part par trade (0,25 % par défaut).
   - Quand on a gagné, la moitié des gains part dans la 🐷 tirelire (on n'y touche plus),
     l'autre moitié forme la 💰 cagnotte de jeu : chaque trade peut en plus risquer 10 % de cette cagnotte.
   - Donc : plus on gagne, plus on joue avec l'argent gagné ; si on perd, on retombe à la petite mise.
🔮 Voyant : juste avant un achat ou une vente, il vérifie deux choses.
   1. La grande tendance (bougies d'1 heure) va dans le même sens.
   2. Il rejoue la même méthode sur l'historique récent de CE marché : si elle y a perdu, il bloque.
   Il ne lit pas l'avenir (personne ne le peut) : il regarde si la situation a souvent bien fini dans le passé.
"""
import time

from indicators import enrich


class SaverBot:
    name = "Économe"

    def __init__(self, store, cfg):
        e = cfg.get("econome") or {}
        self.store, self.enabled = store, e.get("enabled", True)
        self.base_pct = float(e.get("base_risk_pct", 0.25))
        self.lock_share = float(e.get("tirelire_share", 0.5))
        self.play_pct = float(e.get("cagnotte_risk_pct", 10))
        self.max_pct = float(e.get("max_risk_pct", 1.0))

    def capital(self, equity):
        c = self.store.get_state("capital0")
        if not c:
            c = equity
            self.store.set_state("capital0", c)
            self.store.say(self.name, "Toi", f"🐷 Je protège ton capital de départ : {c:,.0f}. On n'en risque que {self.base_pct} % par trade. "
                           "Ensuite on jouera surtout avec les gains.".replace(",", " "), kind="info")
        return c

    def risk_money(self, equity, default_pct):
        if not self.enabled:
            return equity * default_pct / 100
        c = self.capital(equity)
        gains = max(0.0, equity - c)
        cagnotte = gains * (1 - self.lock_share)
        money = c * self.base_pct / 100 + cagnotte * self.play_pct / 100
        money = min(money, equity * self.max_pct / 100)
        self.store.set_state("econome", {"capital": round(c, 2), "gains": round(gains, 2),
                                         "tirelire": round(gains * self.lock_share, 2), "cagnotte": round(cagnotte, 2),
                                         "per_trade": round(money, 2), "below": equity < c})
        return money


class SeerBot:
    name = "Voyant"

    def __init__(self, broker, store, cfg, trainer, bots):
        v = cfg.get("voyant") or {}
        self.broker, self.store, self.cfg, self.trainer = broker, store, cfg, trainer
        self.bots = {b.name: b for b in bots}
        self.enabled = v.get("enabled", True)
        self.big_tf, self.history = v.get("big_timeframe", "H1"), int(v.get("history_bars", 1500))
        self.cache = {}

    def big_trend(self, sym):
        key = (sym, "tf", int(time.time() // 900))
        if key not in self.cache:
            df = self.broker.get_bars(sym, self.big_tf, 260)
            if df is None or len(df) < 220:
                self.cache[key] = None
            else:
                last = enrich(df, self.cfg["strategy"]).iloc[-2]
                self.cache[key] = 1 if last["ema_slow"] > last["ema_trend"] else -1
        return self.cache[key]

    def past(self, bot, sym):
        key = (sym, bot.name, int(time.time() // 3600))
        if key not in self.cache:
            df = self.broker.get_bars(sym, self.cfg["timeframe"], self.history)
            r = self.trainer.replay(bot, enrich(df, self.cfg["strategy"])) if df is not None and len(df) > 300 else []
            self.cache[key] = (len(r), round(sum(r), 1), sum(x > 0 for x in r))
        return self.cache[key]

    def filter(self, signals):
        if not self.enabled:
            return signals
        if len(self.cache) > 400:
            self.cache.clear()
        out = []
        for s in signals:
            why, k = None, 1 if s["side"] == "BUY" else -1
            try:
                t = self.big_trend(s["symbol"])
                s["v_big"] = t == k if t is not None else None
                if t is not None and t != k:
                    why = f"la grande tendance ({self.big_tf}) va dans l'autre sens"
                bot = self.bots.get(s.get("bot", "Analyste"))
                if not why and bot is not None:
                    n, total, wins = self.past(bot, s["symbol"])
                    s["v_past"] = (n, total)
                    if n >= 5 and total < 0:
                        why = f"sur {s['symbol']}, cette méthode a perdu récemment ({total:+} R sur {n} essais, {wins} gagnants)"
                    elif n:
                        s["seer"] = f"🔮 passé récent sur ce marché : {total:+} R sur {n} essais"
            except Exception as e:
                self.store.log(self.name, f"Vérification impossible pour {s['symbol']} : {e}", "warn")
            if not why:
                if s.get("seer"):
                    self.store.react(s.get("chat_id"), self.name, "🔮")
                    self.store.say(self.name, "Risk", f"{s['symbol']} : feu vert. {s['seer']}, grande tendance dans le bon sens.",
                                   kind="info", reply_to=s.get("chat_id"))
                out.append(s)
                continue
            self.store.add_signal(s, 0, "rejeté", why)
            self.store.react(s.get("chat_id"), self.name, "🔮")
            self.store.say(self.name, s.get("bot", "Analyste"), f"Je déconseille {s['symbol']} : {why}.", kind="veto", reply_to=s.get("chat_id"))
        return out
