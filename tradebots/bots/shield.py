"""Bouclier anti-risque : 4 bots de sécurité en plus.

📡 RADAR       : lit les titres d'actualité mondiale (Google Actualités) toutes les 15 minutes : guerres, attaques,
                 sanctions, krach, décisions surprises des banques centrales, piratages crypto...
                 Si un sujet EXPLOSE d'un coup (beaucoup plus de titres que d'habitude), il bloque les nouvelles
                 entrées sur les marchés concernés pendant 1 heure et prévient le Docteur 🩺.
                 Il ne lit PAS les « conseils » de Telegram ou Facebook : la plupart sont faux ou payés.
🔌 DISJONCTEUR : si le compte baisse de plus de 1,5 % en 1 heure, il coupe les nouvelles entrées 2 heures.
                 Si la semaine perd plus de 5 %, il coupe jusqu'à lundi.
🤹 ÉQUILIBRISTE: jamais plus de 2 trades dans le même sens en même temps (si tout le marché se retourne,
                 on ne prend pas tout dans la figure).
🗼 VIGIE       : vérifie que les prix arrivent bien en direct ; si un marché est figé (fermé, coupure),
                 il interdit d'y entrer.
"""
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

ALL = ("",)  # préfixe vide = tous les marchés
TOPICS = {
    "guerre":  ('"missile strike" OR "military strike" OR invasion OR "declares war" OR "nuclear threat"', ALL, "⚔️"),
    "krach":   ('"stock market crash" OR "markets plunge" OR "global selloff" OR "circuit breaker"', ("US500", "SPX", "US30", "NAS", "USTEC", "BTC", "ETH"), "📉"),
    "banques": ('"emergency rate" OR "surprise rate cut" OR "surprise rate hike" OR "emergency meeting" Fed', ALL, "🏦"),
    "petrole": ('OPEC cut OR "oil supply disruption" OR "pipeline attack" OR "tanker attack"', ("USOIL", "UKOIL", "WTI", "BRENT", "SPOT", "XTI", "XBR", "XNG", "NGAS"), "🛢️"),
    "or":      ('"gold soars" OR "gold plunges" OR "gold record high" OR "gold crashes"', ("XAU", "XAG", "GOLD", "SILVER"), "🥇"),
    "crypto":  ('"crypto hack" OR "bitcoin crash" OR "exchange collapse" OR "bitcoin plunges"', ("BTC", "ETH"), "🪙"),
}


class RadarBot:
    name = "Radar"

    def __init__(self, store, cfg):
        r = cfg.get("radar") or {}
        self.store, self.enabled = store, r.get("enabled", True)
        self.every, self.block = float(r.get("every_minutes", 15)) * 60, float(r.get("block_minutes", 60)) * 60
        self.spike, self.min_count = float(r.get("spike_factor", 2.5)), int(r.get("min_titles", 6))
        self.last = 0

    def fetch(self, query):
        url = "https://news.google.com/rss/search?" + urllib.parse.urlencode(
            {"q": query + " when:1h", "hl": "en-US", "gl": "US", "ceid": "US:en"})
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 TradeBots"})
        with urllib.request.urlopen(req, timeout=15) as r:
            root = ET.fromstring(r.read())
        out = []
        for it in root.iter("item"):
            try:
                ts = parsedate_to_datetime(it.findtext("pubDate")).timestamp()
            except Exception:
                ts = time.time()
            out.append({"ts": ts, "title": (it.findtext("title") or "")[:160]})
        return [x for x in out if time.time() - x["ts"] <= 3600]

    def update(self):
        if not self.enabled or time.time() - self.last < self.every:
            return
        self.last = time.time()
        base = self.store.get_state("radar_base", {}) or {}
        alarms = self.store.get_state("radar_alarms", {}) or {}
        heads = []
        for key, (q, markets, ico) in TOPICS.items():
            try:
                items = self.fetch(q)
            except Exception as e:
                self.store.log(self.name, f"Actualités indisponibles ({key}) : {e}", "warn")
                continue
            n, avg = len(items), base.get(key)
            heads += [{**x, "topic": key, "ico": ico} for x in items[:3]]
            if avg is not None and n >= self.min_count and n > max(avg, 1) * self.spike and n < 100:
                if alarms.get(key, 0) < time.time():
                    top = items[0]["title"] if items else ""
                    self.store.say(self.name, "Équipe", f"📡 {ico} Alerte actualité « {key} » : {n} titres en 1 h (d'habitude {avg:.0f}). "
                                   f"Exemple : « {top} ». Je bloque les nouvelles entrées concernées pendant 1 h.", kind="alert")
                alarms[key] = time.time() + self.block
            base[key] = n if avg is None else avg * 0.9 + n * 0.1  # moyenne glissante
        self.store.set_state("radar_base", base)
        self.store.set_state("radar_alarms", {k: v for k, v in alarms.items() if v > time.time()})
        self.store.set_state("headlines", sorted(heads, key=lambda x: -x["ts"])[:12])

    def danger(self, symbol):
        """Retourne le sujet en alerte qui concerne ce marché, sinon None."""
        alarms, s = self.store.get_state("radar_alarms", {}) or {}, symbol.upper()
        for key, until in alarms.items():
            if until > time.time() and s.startswith(TOPICS[key][1]):
                return key
        return None

    def filter(self, signals):
        if not self.enabled:
            return signals
        out = []
        for s in signals:
            k = self.danger(s["symbol"])
            if not k:
                out.append(s)
                continue
            self.store.add_signal(s, 0, "rejeté", f"alerte actualité « {k} »")
            self.store.react(s.get("chat_id"), self.name, "📡")
        return out


class BreakerBot:
    name = "Disjoncteur"

    def __init__(self, store, cfg):
        b = cfg.get("disjoncteur") or {}
        self.store, self.enabled = store, b.get("enabled", True)
        self.hour_drop, self.pause = float(b.get("max_drop_1h_pct", 1.5)), float(b.get("pause_minutes", 120)) * 60
        self.week_drop = float(b.get("max_drop_week_pct", 5.0))

    def blocked(self, equity):
        if not self.enabled:
            return None
        now = time.time()
        until = self.store.get_state("breaker_until", 0) or 0
        if until > now:
            return "le compte a baissé trop vite, pause de sécurité"
        week = time.strftime("%G-%V")
        w = self.store.get_state("week") or {}
        if w.get("id") != week:
            w = {"id": week, "start": equity}
            self.store.set_state("week", w)
        if (w["start"] - equity) / w["start"] * 100 >= self.week_drop:
            if not self.store.get_state("week_stop") == week:
                self.store.set_state("week_stop", week)
                self.store.say(self.name, "Équipe", f"🔌 La semaine perd plus de {self.week_drop} %. Je coupe les nouvelles entrées jusqu'à lundi.", kind="alert")
            return "perte max de la semaine atteinte"
        series = [x for x in self.store.equity_series(200) if now - x["ts"] <= 3600]
        if series:
            top = max(x["equity"] for x in series)
            drop = (top - equity) / top * 100
            if drop >= self.hour_drop:
                self.store.set_state("breaker_until", now + self.pause)
                self.store.say(self.name, "Équipe", f"🔌 Le compte a perdu {drop:.2f} % en moins d'1 heure. "
                               f"Je coupe les nouvelles entrées pendant {self.pause / 60:.0f} minutes, le temps que ça se calme.", kind="alert")
                return "le compte a baissé trop vite"
        return None


class BalanceBot:
    name = "Équilibriste"

    def __init__(self, store, cfg):
        b = cfg.get("equilibriste") or {}
        self.store, self.enabled, self.max_same = store, b.get("enabled", True), int(b.get("max_same_direction", 2))

    def filter(self, signals, positions):
        if not self.enabled:
            return signals
        count = {"BUY": 0, "SELL": 0}
        for p in positions:
            count[p["side"]] += 1
        out = []
        for s in signals:
            if count[s["side"]] >= self.max_same:
                self.store.add_signal(s, 0, "rejeté", f"déjà {self.max_same} trades dans le même sens")
                self.store.react(s.get("chat_id"), self.name, "🤹")
                continue
            count[s["side"]] += 1
            out.append(s)
        return out


class WatchtowerBot:
    name = "Vigie"

    def __init__(self, broker, store, cfg):
        v = cfg.get("vigie") or {}
        self.broker, self.store, self.enabled = broker, store, v.get("enabled", True)
        self.frozen_after = float(v.get("frozen_minutes", 5)) * 60
        self.seen = {}  # symbole -> (dernière heure de prix vue, moment où elle a changé)

    def check(self, symbol):
        info = self.broker.get_symbol_info(symbol)
        if not info or not info.get("bid"):
            return "pas de prix en direct"
        tt = info.get("tick_time")
        if tt is None:
            return None
        old = self.seen.get(symbol)
        if not old or old[0] != tt:
            self.seen[symbol] = (tt, time.time())
            return None
        if time.time() - old[1] > self.frozen_after:
            return "prix figés depuis plusieurs minutes (marché fermé ou coupure)"
        return None

    def filter(self, signals):
        if not self.enabled:
            return signals
        out = []
        for s in signals:
            why = self.check(s["symbol"])
            if why:
                self.store.add_signal(s, 0, "rejeté", why)
                self.store.react(s.get("chat_id"), self.name, "🗼")
            else:
                out.append(s)
        return out

    def tick(self, symbols):
        """Appelé à chaque tour pour suivre les prix de tous les marchés."""
        if self.enabled:
            for sym in symbols:
                try:
                    self.check(sym)
                except Exception:
                    pass
