"""🩺 DOCTEUR : examine chaque trade EN COURS à chaque tour (gagnant ou perdant) et le ferme avant la chute
si plusieurs signes de danger s'additionnent. Il fait parler plusieurs bots :

    🔮 Voyant      : la grande tendance (1 heure) s'est retournée contre nous          (+2)
    🧠 Analyste    : les moyennes se sont croisées contre nous (la tendance est cassée) (+2)
    🚨 Sentinelle  : grosse bougie contre nous (plus de 2 fois la normale)             (+1)
    📈 Élan        : le RSI est passé de l'autre côté de 50                            (+1)
    📰 Journaliste : une grosse annonce arrive dans moins de 15 minutes               (+1, +2 si on gagne : on encaisse avant)
    📡 Radar       : l'actualité mondiale est en alerte sur ce marché                  (+1)
    🌙 Veilleur    : vendredi soir, le marché va fermer tout le week-end               (fermeture des trades non crypto)

Note de danger ≥ 3 : il ferme le trade (une petite perte vaut mieux qu'une grosse ; un gain vaut mieux que rien).
Pour ne pas fermer à tort un trade perdant qui pourrait remonter, il exige alors qu'au moins un des deux gros
signes (tendance retournée ou moyennes croisées) soit présent : un simple coup de vent ne suffit pas.
"""
import time

from .news import AFFECTS


class DoctorBot:
    name = "Docteur"

    def __init__(self, broker, store, cfg, voyant, journaliste, veilleur, radar=None):
        d = cfg.get("docteur") or {}
        self.broker, self.store = broker, store
        self.voyant, self.journaliste, self.veilleur, self.radar = voyant, journaliste, veilleur, radar
        self.enabled = d.get("enabled", True) and hasattr(broker, "close_position")
        self.limit = int(d.get("danger_limit", 3))
        self.min_age = int(d.get("min_minutes", 10)) * 60
        self.opened = {}

    def run(self, positions, markets):
        if not self.enabled:
            return
        now = time.time()
        for p in positions:
            t, k = str(p["ticket"]), 1 if p["side"] == "BUY" else -1
            self.opened.setdefault(t, now)
            # vendredi soir : pas de trade ouvert pendant le week-end (sauf crypto)
            why_closed = self.veilleur.why_closed(p["symbol"]) if self.veilleur.enabled else None
            if why_closed and "vendredi" in why_closed:
                self.close(p, ["🌙 vendredi soir, le marché ferme tout le week-end"], 0)
                continue
            if now - self.opened[t] < self.min_age:
                continue  # on laisse au trade le temps de respirer
            df = markets.get(p["symbol"])
            if df is None or len(df) < 5:
                continue
            last = df.iloc[-2]
            score, signs = 0, []
            try:
                big = self.voyant.big_trend(p["symbol"])
            except Exception:
                big = None
            if big is not None and big != k:
                score += 2; signs.append("🔮 grande tendance retournée")
            if k * (float(last["ema_fast"]) - float(last["ema_slow"])) < 0:
                score += 2; signs.append("🧠 moyennes croisées contre nous")
            atr = float(last["atr"]) or 1e-12
            if k * (float(last["close"]) - float(last["open"])) < 0 and float(last["high"] - last["low"]) / atr > 2:
                score += 1; signs.append("🚨 grosse bougie contre nous")
            if (k > 0 and last["rsi"] < 50) or (k < 0 and last["rsi"] > 50):
                score += 1; signs.append("📈 l'élan a changé de côté")
            soon = [e for e in self.journaliste.events if e["impact"] == "High" and 0 <= e["ts"] - now <= 900
                    and p["symbol"].upper().startswith(AFFECTS.get(e["cur"], ()))]
            if soon:
                score += 2 if (p.get("profit") or 0) > 0 else 1
                signs.append(f"📰 grosse annonce dans {int((soon[0]['ts'] - now) / 60)} min")
            alert = self.radar.danger(p["symbol"]) if self.radar else None
            if alert:
                score += 1; signs.append(f"📡 alerte actualité « {alert} »")
            if score >= self.limit and (p.get("profit") or 0) < 0 and "🔮 grande tendance retournée" not in signs \
                    and "🧠 moyennes croisées contre nous" not in signs:
                continue  # trade perdant : on ne coupe que si la tendance elle-même a changé (sinon on laisse le stop faire)
            if score >= self.limit:
                self.close(p, signs, score)

    def close(self, p, signs, score):
        ok, msg = self.broker.close_position(p["ticket"], "docteur")
        if ok:
            res = "gain en poche" if (p.get("profit") or 0) >= 0 else "perte limitée avant le stop"
            self.store.log(self.name, f"{p['symbol']} fermé ({p.get('profit', 0):+.2f}) — danger {score} : " + ", ".join(signs))
            self.store.say(self.name, "Équipe", f"🩺 J'ai fermé {p['symbol']} à {p.get('profit', 0):+.2f} ({res}). "
                           f"Signes de danger : {' · '.join(signs)}.", kind="alert" if (p.get("profit") or 0) < 0 else "win")
        else:
            self.store.log(self.name, f"Fermeture de {p['symbol']} impossible : {msg}", "warn")
