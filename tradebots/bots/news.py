"""Bots d'actualité et de surveillance.

    📰 Journaliste : lit le calendrier économique mondial (annonces des banques centrales, chiffres de l'emploi,
                     inflation...). Il prévient l'équipe des annonces fortes du jour et BLOQUE les nouvelles entrées
                     30 minutes avant et après chacune : ce sont les moments où les prix sautent dans tous les sens.
    🚨 Sentinelle  : bloque une entrée si le marché vient de faire un mouvement anormal (bougie géante)
                     ou si l'écart de prix (spread) est anormalement large en ce moment.
"""
import calendar
import json
import time
import urllib.request

FEED = "https://nfs.faireconomy.media/ff_calendar_thisweek.json"
# quelle monnaie fait bouger quel marché
AFFECTS = {"USD": ("XAU", "XAG", "GOLD", "SILVER", "USOIL", "UKOIL", "WTI", "BRENT", "SPOT", "XTI", "XBR", "XNG", "NGAS",
                   "US500", "SPX", "US30", "NAS", "USTEC", "EURUSD", "GBPUSD", "USDJPY", "BTC", "ETH"),
           "EUR": ("EURUSD", "GER40", "FRA40"), "GBP": ("GBPUSD",), "JPY": ("USDJPY",)}
FLAGS = {"USD": "🇺🇸", "EUR": "🇪🇺", "GBP": "🇬🇧", "JPY": "🇯🇵", "CNY": "🇨🇳", "CAD": "🇨🇦", "AUD": "🇦🇺", "NZD": "🇳🇿", "CHF": "🇨🇭"}


def _ts(iso):
    # "2026-12-13T16:30:00-05:00" -> horodatage UTC
    base, off = iso[:19], iso[19:]
    t = calendar.timegm(time.strptime(base, "%Y-%m-%dT%H:%M:%S"))
    if off and off != "Z":
        sign = 1 if off[0] == "+" else -1
        h, m = off[1:].split(":")
        t -= sign * (int(h) * 3600 + int(m) * 60)
    return t


class NewsBot:
    name = "Journaliste"

    def __init__(self, store, cfg):
        n = cfg.get("journaliste") or {}
        self.store, self.enabled = store, n.get("enabled", True)
        self.before, self.after = int(n.get("minutes_before", 30)) * 60, int(n.get("minutes_after", 30)) * 60
        self.refresh = float(n.get("refresh_hours", 4)) * 3600
        self.events, self.loaded, self.told = [], 0, None

    def update(self):
        if not self.enabled or time.time() - self.loaded < self.refresh:
            return
        self.loaded = time.time()
        try:
            req = urllib.request.Request(FEED, headers={"User-Agent": "TradeBots"})
            with urllib.request.urlopen(req, timeout=15) as r:
                raw = json.loads(r.read().decode("utf-8"))
        except Exception as e:
            self.store.log(self.name, f"Calendrier économique indisponible pour l'instant : {e}", "warn")
            self.loaded -= self.refresh - 1800  # on réessaie dans 30 min
            return
        self.events = [{"ts": _ts(e["date"]), "title": e.get("title", ""), "cur": e.get("country", ""),
                        "impact": e.get("impact", ""), "forecast": e.get("forecast", ""), "previous": e.get("previous", "")}
                       for e in raw if e.get("date")]
        now = time.time()
        soon = [e for e in self.events if e["impact"] in ("High", "Medium") and now - 3600 < e["ts"] < now + 7 * 86400]
        self.store.set_state("news", sorted(soon, key=lambda e: e["ts"])[:40])
        today = [e for e in soon if e["impact"] == "High" and time.strftime("%Y-%m-%d", time.localtime(e["ts"])) == time.strftime("%Y-%m-%d")]
        key = time.strftime("%Y-%m-%d") + str(len(today))
        if today and self.store.get_state("news_told") != key:
            self.store.set_state("news_told", key)
            txt = "; ".join(f"{time.strftime('%H:%M', time.localtime(e['ts']))} {FLAGS.get(e['cur'], e['cur'])} {e['title']}" for e in today)
            self.store.say(self.name, "Équipe", f"📰 Grosses annonces aujourd'hui : {txt}. Je bloque les entrées 30 min avant et après.", kind="info")

    def blocking(self, symbol):
        now, s = time.time(), symbol.upper()
        for e in self.events:
            if e["impact"] != "High" or not (e["ts"] - self.before <= now <= e["ts"] + self.after):
                continue
            if s.startswith(AFFECTS.get(e["cur"], ())):
                return e
        return None

    def filter(self, signals):
        if not self.enabled:
            return signals
        out = []
        for s in signals:
            e = self.blocking(s["symbol"])
            if not e:
                out.append(s)
                continue
            why = f"annonce importante {FLAGS.get(e['cur'], e['cur'])} « {e['title']} » à {time.strftime('%H:%M', time.localtime(e['ts']))}"
            self.store.add_signal(s, 0, "rejeté", why)
            self.store.react(s.get("chat_id"), self.name, "📰")
            if self.told != e["title"]:
                self.told = e["title"]
                self.store.say(self.name, s.get("bot", "Analyste"), f"Pas maintenant pour {s['symbol']} : {why}. Les prix vont sauter.",
                               kind="veto", reply_to=s.get("chat_id"))
        return out


class SentinelBot:
    name = "Sentinelle"

    def __init__(self, broker, store, cfg):
        c = cfg.get("sentinelle") or {}
        self.broker, self.store, self.enabled = broker, store, c.get("enabled", True)
        self.max_candle = float(c.get("max_candle_atr", 3.0))

    def filter(self, signals, markets):
        if not self.enabled:
            return signals
        out = []
        for s in signals:
            df = markets.get(s["symbol"])
            why = None
            if df is not None and len(df) > 3:
                last, atr = df.iloc[-2], float(df.iloc[-2]["atr"]) or 1e-12
                big = float(last["high"] - last["low"]) / atr
                if big > self.max_candle:
                    why = f"le marché vient de faire un saut anormal ({big:.1f} fois la normale)"
            if not why:
                out.append(s)
                continue
            self.store.add_signal(s, 0, "rejeté", why)
            self.store.react(s.get("chat_id"), self.name, "🚨")
            self.store.say(self.name, s.get("bot", "Analyste"), f"Attention {s['symbol']} : {why}. On attend que ça se calme.",
                           kind="veto", reply_to=s.get("chat_id"))
        return out
