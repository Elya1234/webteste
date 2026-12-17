"""Connexion à MetaTrader 5 (Windows + terminal MT5 installé et ouvert)."""
import pandas as pd

from .base import Broker

try:
    import MetaTrader5 as mt5
except ImportError:  # pas sous Windows ou paquet absent
    mt5 = None

# Le même marché porte des noms différents selon le broker (Pepperstone : SpotCrude, NatGas...).
ALIASES = {
    "XAUUSD": ["GOLD", "XAUUSD"],
    "XAGUSD": ["SILVER", "XAGUSD"],
    "USOIL": ["SpotCrude", "WTI", "XTIUSD", "USOUSD", "CL-OIL", "OILCash", "CrudeOIL"],
    "UKOIL": ["SpotBrent", "BRENTCash", "BRENT", "XBRUSD", "UKOUSD", "BRN", "UKOILCash"],
    "XNGUSD": ["NatGas", "NGASCash", "NGAS", "NATGAS", "XNGUSD", "NG"],
    "US500": ["US500", "SPX500", "SP500", "US500Cash", "SPX", "USA500"],
    "EURUSD": ["EURUSD"],
    "BTCUSD": ["BTCUSD", "BITCOIN", "BTCUSDT"],
}


class MT5Broker(Broker):
    name = "mt5"

    def __init__(self, cfg):
        if mt5 is None:
            raise RuntimeError("Le paquet MetaTrader5 est introuvable. Il fonctionne uniquement sous Windows : "
                               "pip install MetaTrader5")
        self.cfg = cfg
        self.magic = int(cfg.get("magic", 770077))
        self.TF = {"M1": mt5.TIMEFRAME_M1, "M5": mt5.TIMEFRAME_M5, "M15": mt5.TIMEFRAME_M15,
                   "M30": mt5.TIMEFRAME_M30, "H1": mt5.TIMEFRAME_H1, "H4": mt5.TIMEFRAME_H4,
                   "D1": mt5.TIMEFRAME_D1}

    @staticmethod
    def running_terminals():
        """Chemins des MetaTrader 5 déjà ouverts sur ce PC (Windows)."""
        import subprocess
        try:
            out = subprocess.run(["powershell", "-NoProfile", "-Command",
                                  "Get-Process terminal64 -ErrorAction SilentlyContinue | ForEach-Object { $_.Path }"],
                                 capture_output=True, text=True, timeout=20).stdout
            return [x.strip() for x in out.splitlines() if x.strip()]
        except Exception:
            return []

    @staticmethod
    def find_terminal(server):
        """On se branche de préférence sur le MetaTrader DÉJÀ OUVERT (celui que tu vois à l'écran).
        S'il y en a plusieurs, ou aucun, on prend celui du broker du serveur (XM.COM-MT5 -> dossier « XM »)."""
        import glob
        import os
        import re
        word = re.split(r"[^A-Za-z]", server)[0].lower()

        def match(exe):
            folder = os.path.basename(os.path.dirname(exe)).lower()
            return len(word) >= 2 and (word in folder or (len(word) >= 6 and word[:6] in folder))

        running = MT5Broker.running_terminals()
        if len(running) == 1:
            return running[0]
        for exe in running:
            if match(exe):
                return exe
        roots = [os.environ.get(k) for k in ("ProgramFiles", "ProgramFiles(x86)", "APPDATA", "LOCALAPPDATA")]
        found = []
        for r in filter(None, roots):
            found += sorted(glob.glob(os.path.join(r, "*", "terminal64.exe")))
        for exe in found:
            if match(exe):
                return exe
        return running[0] if running else None

    def connect(self):
        kwargs = {}
        path = self.cfg.get("path") or self.find_terminal(self.cfg.get("server") or "")
        if path:
            kwargs["path"] = path
        if self.cfg.get("login"):
            kwargs.update(login=int(self.cfg["login"]), password=self.cfg["password"], server=self.cfg["server"])
        kwargs["timeout"] = int(self.cfg.get("timeout_ms", 60000))  # MetaTrader lent à démarrer : on lui laisse 1 minute
        if not mt5.initialize(**kwargs):
            opened = len(self.running_terminals())
            where = f"{kwargs.get('path') or 'MetaTrader par défaut'} ; MetaTrader ouverts : {opened}"
            raise RuntimeError(f"Connexion MT5 impossible : {mt5.last_error()} [{where}]")
        info = mt5.account_info()
        if info is None:
            raise RuntimeError(f"Compte MT5 introuvable : {mt5.last_error()}")
        self.is_demo = info.trade_mode == mt5.ACCOUNT_TRADE_MODE_DEMO
        return info

    def resolve_symbols(self, wanted):
        """Trouve le vrai nom chez ce broker de chaque marché demandé.
        Retourne (liste des noms trouvés, {demandé: trouvé}, [introuvables])."""
        names = [x.name for x in (mt5.symbols_get() or [])]
        exact = {n.upper(): n for n in names}
        found, mapping, missing = [], {}, []
        for w in wanted:
            real = None
            for cand in [w] + [a for a in ALIASES.get(w.upper(), []) if a.upper() != w.upper()]:
                c = cand.upper()
                if c in exact:  # nom exact
                    real = exact[c]
                    break
                pref = sorted(n for n in names if n.upper().startswith(c) and len(n) - len(c) <= 6
                              and (not n[len(c):len(c) + 1].isalnum() or n[len(c):].islower()))  # suffixe du broker : XAUUSD.m, US500.cash...
                if pref:
                    real = pref[0]
                    break
            if real and real not in found:
                mt5.symbol_select(real, True)
                found.append(real)
                mapping[w] = real
            elif not real:
                missing.append(w)
        return found, mapping, missing

    def shutdown(self):
        mt5.shutdown()

    def get_bars(self, symbol, timeframe, n):
        mt5.symbol_select(symbol, True)
        rates = mt5.copy_rates_from_pos(symbol, self.TF[timeframe], 0, n)
        if rates is None or len(rates) == 0:
            return None
        df = pd.DataFrame(rates)
        df["time"] = pd.to_datetime(df["time"], unit="s")
        return df[["time", "open", "high", "low", "close"]]

    def get_symbol_info(self, symbol):
        s = mt5.symbol_info(symbol)
        if s is None:
            return None
        tick = mt5.symbol_info_tick(symbol)
        return {"tick_size": s.trade_tick_size, "tick_value": s.trade_tick_value,
                "volume_min": s.volume_min, "volume_max": s.volume_max, "volume_step": s.volume_step,
                "spread": (tick.ask - tick.bid) if tick else s.spread * s.point,
                "digits": s.digits, "bid": tick.bid if tick else None, "ask": tick.ask if tick else None,
                "filling_mode": s.filling_mode, "stops_level": s.trade_stops_level * s.point,
                "tick_time": tick.time if tick else None}

    def get_account(self):
        a = mt5.account_info()
        return {"balance": a.balance, "equity": a.equity, "currency": a.currency,
                "login": a.login, "name": a.name, "server": a.server, "company": a.company,
                "leverage": a.leverage, "is_demo": a.trade_mode == mt5.ACCOUNT_TRADE_MODE_DEMO,
                "margin_free": a.margin_free}

    def get_positions(self):
        out = []
        for p in mt5.positions_get() or []:
            if p.magic != self.magic:
                continue  # on ne touche qu'aux positions des bots
            out.append({"ticket": p.ticket, "symbol": p.symbol,
                        "side": "BUY" if p.type == mt5.POSITION_TYPE_BUY else "SELL",
                        "volume": p.volume, "entry": p.price_open, "sl": p.sl, "tp": p.tp,
                        "price": p.price_current, "profit": p.profit})
        return out

    def _filling(self, info):
        fm = info["filling_mode"]
        if fm & 1:
            return mt5.ORDER_FILLING_FOK
        if fm & 2:
            return mt5.ORDER_FILLING_IOC
        return mt5.ORDER_FILLING_RETURN

    def place_order(self, symbol, side, volume, sl, tp, comment=""):
        info = self.get_symbol_info(symbol)
        price = info["ask"] if side == "BUY" else info["bid"]
        req = {"action": mt5.TRADE_ACTION_DEAL, "symbol": symbol, "volume": float(volume),
               "type": mt5.ORDER_TYPE_BUY if side == "BUY" else mt5.ORDER_TYPE_SELL,
               "price": price, "sl": round(sl, info["digits"]), "tp": round(tp, info["digits"]),
               "deviation": 20, "magic": self.magic, "comment": comment[:30],
               "type_time": mt5.ORDER_TIME_GTC, "type_filling": self._filling(info)}
        r = mt5.order_send(req)
        if r is None:
            return False, f"order_send a échoué : {mt5.last_error()}"
        if r.retcode != mt5.TRADE_RETCODE_DONE:
            return False, f"refusé par le broker (code {r.retcode}) : {r.comment}"
        return True, f"ticket {r.order} @ {r.price}"

    def closed_info(self, ticket):
        """Résultat réel d'une position fermée (historique des transactions MT5)."""
        deals = mt5.history_deals_get(position=ticket) or []
        if not deals:
            return None
        out = [d for d in deals if d.entry in (mt5.DEAL_ENTRY_OUT, mt5.DEAL_ENTRY_OUT_BY)]
        pnl = sum(d.profit + d.commission + d.swap for d in deals)
        why = "fermée"
        if out:
            why = {mt5.DEAL_REASON_SL: "stop loss", mt5.DEAL_REASON_TP: "take profit"}.get(out[-1].reason, "fermée")
            if why == "fermée" and "gourmand" in (out[-1].comment or ""):
                why = "pas gourmand"
            elif why == "fermée" and "docteur" in (out[-1].comment or ""):
                why = "docteur"
        return {"exit": out[-1].price if out else None, "pnl": round(pnl, 2), "why": why}

    def close_position(self, ticket, why="fermeture"):
        p = next((x for x in self.get_positions() if x["ticket"] == ticket), None)
        if not p:
            return False, "position introuvable"
        info = self.get_symbol_info(p["symbol"])
        buy = p["side"] == "BUY"
        r = mt5.order_send({"action": mt5.TRADE_ACTION_DEAL, "symbol": p["symbol"], "volume": p["volume"],
                            "type": mt5.ORDER_TYPE_SELL if buy else mt5.ORDER_TYPE_BUY, "position": ticket,
                            "price": info["bid"] if buy else info["ask"], "deviation": 20, "magic": self.magic,
                            "comment": why[:30], "type_time": mt5.ORDER_TIME_GTC, "type_filling": self._filling(info)})
        if r is None or r.retcode != mt5.TRADE_RETCODE_DONE:
            return False, f"refusé ({getattr(r, 'retcode', mt5.last_error())})"
        return True, "fermé"

    def modify_sl(self, ticket, sl, tp):
        p = next((x for x in self.get_positions() if x["ticket"] == ticket), None)
        if not p:
            return False, "position introuvable"
        info = self.get_symbol_info(p["symbol"])
        r = mt5.order_send({"action": mt5.TRADE_ACTION_SLTP, "symbol": p["symbol"], "position": ticket,
                            "sl": round(sl, info["digits"]), "tp": round(tp, info["digits"]), "magic": self.magic})
        if r is None or r.retcode != mt5.TRADE_RETCODE_DONE:
            return False, f"refusé ({getattr(r, 'retcode', mt5.last_error())})"
        return True, "ok"

    def close_all(self):
        msgs = []
        for p in self.get_positions():
            info = self.get_symbol_info(p["symbol"])
            buy = p["side"] == "BUY"
            req = {"action": mt5.TRADE_ACTION_DEAL, "symbol": p["symbol"], "volume": p["volume"],
                   "type": mt5.ORDER_TYPE_SELL if buy else mt5.ORDER_TYPE_BUY, "position": p["ticket"],
                   "price": info["bid"] if buy else info["ask"], "deviation": 20, "magic": self.magic,
                   "comment": "kill switch", "type_time": mt5.ORDER_TIME_GTC,
                   "type_filling": self._filling(info)}
            r = mt5.order_send(req)
            msgs.append(f"{p['symbol']} #{p['ticket']}: {'fermée' if r and r.retcode == mt5.TRADE_RETCODE_DONE else 'ÉCHEC'}")
        return msgs
