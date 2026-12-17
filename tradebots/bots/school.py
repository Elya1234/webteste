"""Bots « école » : ils rendent l'équipe plus sage.

    🎓 Professeur  : applique des règles classiques de trading avant chaque entrée
                     (gain visé au moins 1,5 x la perte possible, pas deux paris sur des marchés jumeaux)
                     et explique une règle par jour.
    🏋️ Entraîneur : rejoue chaque méthode sur l'historique des marchés (des semaines de bougies),
                     puis met sur le banc les bots chercheurs qui perdent, et les rappelle s'ils redeviennent bons.
"""
import threading
import time

# marchés qui bougent presque pareil : prendre les deux dans le même sens double le risque
TWINS = [("XAU", "XAG", "GOLD", "SILVER"), ("USOIL", "UKOIL", "WTI", "BRENT", "SPOTCRUDE", "SPOTBRENT", "XTI", "XBR"),
         ("US500", "SPX", "US30", "NAS100", "USTEC")]

LESSONS = [  # grandes idées des classiques du trading, résumées avec nos mots
    "Règle n°1 : ne jamais risquer plus qu'une petite part du capital sur un trade. Chez nous : 0,25 % plus un peu des gains.",
    "Règle n°2 : toujours un stop. Une perte prévue est petite ; une perte sans stop peut tout emporter.",
    "Règle n°3 : viser plus que ce qu'on risque. Avec un gain visé 2 fois plus grand, gagner 1 fois sur 2 suffit.",
    "Règle n°4 : suivre la tendance. « La tendance est ton amie » : nager contre le courant coûte cher.",
    "Règle n°5 : ne pas s'acharner après des pertes. Le Coach impose une pause, c'est voulu.",
    "Règle n°6 : moins de trades mais de meilleure qualité. Chaque trade coûte un écart de prix (spread).",
    "Règle n°7 : ne pas parier deux fois sur la même chose (or + argent, WTI + Brent) : c'est doubler le risque.",
    "Règle n°8 : on juge une méthode sur des dizaines de trades, jamais sur un seul.",
    "Idée de Jesse Livermore : l'argent se gagne en ATTENDANT le bon moment, pas en s'agitant.",
    "Idée de Jesse Livermore : couper vite les pertes, laisser courir les gains. Le Gardien 🔒 fait exactement ça.",
    "Idée de Mark Douglas : chaque trade est un pile ou face légèrement en notre faveur ; ce qui compte, c'est la série.",
    "Idée de Mark Douglas : accepter la perte AVANT d'entrer. Chez nous elle est calculée d'avance par Risk.",
    "Idée de Van Tharp : la taille de la mise compte plus que le choix du trade. D'où l'Économe 🐷.",
    "Idée de Van Tharp : pense en « R » (la perte prévue). Gagner 2 R et perdre 1 R, c'est ça la machine à gagner.",
    "Idée des « Turtle traders » : des règles simples suivies sans exception battent les intuitions.",
    "Idée des « Turtle traders » : les cassures (le Chasseur 🏹) ratent souvent, mais les rares qui marchent paient tout.",
    "Idée d'Alexander Elder : regarder la grande tendance avant la petite. C'est le travail du Voyant 🔮.",
    "Idée d'Alexander Elder : tenir un journal de ses trades. Le Comptable 📒 le fait pour toi chaque soir.",
    "Idée de Warren Buffett : règle n°1, ne pas perdre d'argent ; règle n°2, ne pas oublier la règle n°1.",
    "Idée de Paul Tudor Jones : jouer d'abord la défense. Les bots de sécurité passent avant les chercheurs.",
    "Idée d'Ed Seykota : les gagnants perdent souvent un peu, les perdants perdent rarement mais beaucoup.",
    "Idée de Nassim Taleb : se méfier des événements rares et violents. Le Journaliste 📰 et la Sentinelle 🚨 veillent.",
    "Règle des pros : ne jamais augmenter la mise pour « se refaire » après une perte.",
    "Règle des pros : la nuit et le week-end, les écarts de prix s'élargissent. Le Veilleur 🌙 bloque ces heures.",
    "Règle des pros : un robot qui promet de gagner tous les jours sans risque est une arnaque.",
    "Règle des pros : retirer régulièrement une partie des gains. C'est le rôle de la tirelire 🐷.",
    "Règle des pros : tester sur le passé avant de jouer. L'Entraîneur 🏋️ le refait toutes les 6 heures.",
    "Règle des pros : ne pas trader pendant les grosses annonces sans plan. On les évite.",
    "Règle des pros : la patience paie. Une journée sans trade n'est pas une journée perdue.",
    "Règle des pros : ne changer les réglages qu'après beaucoup de trades, jamais sur un coup de tête.",
]


def family(symbol):
    s = symbol.upper()
    for g in TWINS:
        if any(s.startswith(x) for x in g):
            return g[0]
    return s


class ProfessorBot:
    name = "Professeur"

    def __init__(self, store, cfg):
        p = cfg.get("professeur") or {}
        self.store, self.enabled = store, p.get("enabled", True)
        self.min_rr = float(p.get("min_reward_risk", 1.5))

    def lesson(self):
        today = time.strftime("%Y-%m-%d")
        if self.store.get_state("lesson_day") == today or time.localtime().tm_hour < 9:
            return
        self.store.set_state("lesson_day", today)
        self.store.say(self.name, "Toi", "🎓 " + LESSONS[time.localtime().tm_yday % len(LESSONS)], kind="info")

    def filter(self, signals, positions):
        if not self.enabled:
            return signals
        out, held = [], {(family(p["symbol"]), p["side"]) for p in positions}
        for s in signals:
            risk, reward = abs(s["entry"] - s["sl"]), abs(s["tp"] - s["entry"])
            why = None
            if risk <= 0 or reward / risk < self.min_rr:
                why = f"gain visé trop petit par rapport au risque (il faut au moins {self.min_rr} fois plus)"
            elif (family(s["symbol"]), s["side"]) in held:
                why = "on a déjà un pari dans le même sens sur un marché jumeau : ce serait doubler le risque"
            if why:
                self.store.add_signal(s, 0, "rejeté", why)
                self.store.react(s.get("chat_id"), self.name, "🎓")
                self.store.say(self.name, s.get("bot", "Analyste"), f"Non pour {s['symbol']} : {why}.", kind="veto", reply_to=s.get("chat_id"))
                continue
            held.add((family(s["symbol"]), s["side"]))
            out.append(s)
        return out


class TrainerBot:
    """Rejoue les méthodes sur l'historique dans un fil séparé (ne ralentit pas l'équipe)."""
    name = "Entraîneur"

    def __init__(self, broker, store, cfg, bots):
        t = cfg.get("entraineur") or {}
        self.broker, self.store, self.cfg, self.bots = broker, store, cfg, bots
        self.enabled = t.get("enabled", True)
        self.bars, self.every = int(t.get("history_bars", 2000)), float(t.get("every_hours", 6)) * 3600
        self.min_trades, self.cost_r = int(t.get("min_trades", 12)), float(t.get("cost_r", 0.08))
        self.last, self.running = 0, False

    def maybe_start(self):
        if not self.enabled or self.running or time.time() - self.last < self.every:
            return
        self.running, self.last = True, time.time()
        data = {}  # on lit les bougies ici, dans le fil principal (MetaTrader n'aime pas être appelé de deux fils)
        for sym in self.cfg["symbols"]:
            try:
                df = self.broker.get_bars(sym, self.cfg["timeframe"], self.bars)
                if df is not None and len(df) > 300:
                    data[sym] = df
            except Exception:
                pass
        threading.Thread(target=self._safe, args=(data,), daemon=True).start()

    def _safe(self, data):
        try:
            self.train(data)
        except Exception as e:
            self.store.log(self.name, f"Entraînement interrompu : {e}", "error")
        finally:
            self.running = False

    def replay(self, bot, df):
        """Retourne la liste des résultats en R (1 R = la perte prévue) de chaque signal passé."""
        res, i, n = [], 230, len(df)
        hi, lo = df["high"].to_numpy(), df["low"].to_numpy()
        while i < n - 2:
            s = bot.analyse("x", df.iloc[: i + 2])
            if not s:
                i += 1
                continue
            R = abs(s["entry"] - s["sl"]) or 1e-12
            up = s["side"] == "BUY"
            out = None
            for j in range(i + 1, n):
                if (lo[j] <= s["sl"]) if up else (hi[j] >= s["sl"]):
                    out = -1.0
                elif (hi[j] >= s["tp"]) if up else (lo[j] <= s["tp"]):
                    out = abs(s["tp"] - s["entry"]) / R
                if out is not None:
                    break
            if out is None:
                break
            res.append(out - self.cost_r)
            i = j + 1  # un seul trade à la fois par marché
        return res

    def train(self, raw):
        from indicators import enrich
        if not raw:
            return
        self.store.say(self.name, "Équipe", "🏋️ Je rejoue chaque méthode sur l'historique des marchés pour voir lesquelles marchent en ce moment.")
        data = {k: enrich(v, self.cfg["strategy"]) for k, v in raw.items()}
        report = {}
        for bot in self.bots:
            r = []
            for df in data.values():
                r += self.replay(bot, df)
            n, wins = len(r), sum(x > 0 for x in r)
            total = round(sum(r), 1)
            real = next((b for b in self.store.stats().get("by_bot", []) if b["bot"] == bot.name), None)
            bench = (n >= self.min_trades and total < 0) or (real is not None and real["n"] >= 10 and real["pnl"] < 0)
            if not getattr(bot, "always_on", False):
                was = getattr(bot, "benched", False)
                bot.benched = bench
                if bench != was:
                    self.store.say(self.name, bot.name,
                                   f"{bot.name}, sur le banc pour l'instant : ta méthode perd en ce moment ({total:+} R sur {n} essais)."
                                   if bench else f"{bot.name}, tu reviens sur le terrain : ta méthode refonctionne ({total:+} R).",
                                   kind="veto" if bench else "approve")
            report[bot.name] = {"n": n, "win_rate": round(wins / n * 100) if n else None, "total_r": total,
                                "benched": bool(getattr(bot, "benched", False))}
        self.store.set_state("training", {"ts": time.time(), "bars": self.bars, "markets": len(data), "bots": report})
        best = max(report.items(), key=lambda x: x[1]["total_r"]) if report else None
        txt = ", ".join(f"{k} {v['total_r']:+} R" + (" 💤" if v["benched"] else "") for k, v in report.items())
        self.store.say(self.name, "Toi", f"🏋️ Entraînement fini sur {len(data)} marchés ({self.bars} bougies chacun) : {txt}. "
                       + (f"Le plus fort en ce moment : {best[0]}." if best else "")
                       + " (1 R = la perte prévue d'un trade ; frais estimés déjà retirés.)", kind="info")
