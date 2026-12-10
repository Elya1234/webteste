"""Connexion à Binance (crypto, « spot » : on achète une crypto puis on la revend, sans levier).

Fonctionne partout (Linux, Windows, Mac) : pas besoin de MetaTrader.
Sécurité :
  - la clé API doit avoir le droit de TRADER mais JAMAIS celui de RETIRER ;
  - chaque achat est aussitôt protégé chez Binance par un ordre OCO (stop + objectif) :
    même si l'ordinateur des bots s'éteint, Binance coupera la perte ou prendra le gain.
"""
import hashlib
import hmac
import os
import time
from decimal import ROUND_DOWN, ROUND_UP, Decimal
from urllib.parse import urlencode

import pandas as pd
import requests

from .base import Broker

URLS = {
    "testnet": "https://testnet.binance.vision",   # démo officielle (clés sur testnet.binance.vision)
    "demo": "https://demo-api.binance.com",        # « Démo trading » de Binance (clés créées dans le mode démo)
    "live": "https://api.binance.com",             # VRAI argent
}
TF = {"M1": "1m", "M5": "5m", "M15": "15m", "M30": "30m", "H1": "1h", "H4": "4h", "D1": "1d"}
ERRORS = {
    -2015: "clé API refusée (clé fausse, mauvaise adresse IP autorisée, ou droit « trading » non coché)",
    -2014: "clé API mal copiée",
    -1022: "clé secrète fausse (signature invalide)",
    -1021: "l'horloge de l'ordinateur n'est pas à l'heure",
    -2010: "ordre refusé par Binance",
    -1013: "quantité ou prix hors des limites de Binance",
}


class BinanceError(RuntimeError):
    pass


def _dec(x):
    return Decimal(str(x))


def _floor(x, step):
    step = _dec(step)
    return (_dec(x) / step).to_integral_value(ROUND_DOWN) * step if step > 0 else _dec(x)


def _ceil(x, step):
    step = _dec(step)
    return (_dec(x) / step).to_integral_value(ROUND_UP) * step if step > 0 else _dec(x)


def _s(d):
    """Décimal -> texte sans notation scientifique ni zéros inutiles."""
    t = format(_dec(d).normalize(), "f")
    return t


class BinanceBroker(Broker):
    name = "binance"
    can_short = False

    def __init__(self, cfg, store, network="testnet"):
        self.cfg, self.store, self.network = cfg, store, network
        self.base = cfg.get("base_url") or URLS[network]
        self.key = os.environ.get("BINANCE_API_KEY") or cfg.get("api_key") or ""
        self.secret = os.environ.get("BINANCE_API_SECRET") or cfg.get("api_secret") or ""
        self.quote = cfg.get("quote", "USDT")
        self.http = requests.Session()
        self.http.headers["X-MBX-APIKEY"] = self.key
        self.offset = 0
        self.filters = {}
        self.closed = {}
        self.is_demo = network != "live"
        self.positions = self.store.get_state("binance_positions") or []

    # ------------------------------------------------------------------ HTTP
    def _req(self, method, path, params=None, signed=False):
        params = {k: v for k, v in (params or {}).items() if v is not None}
        if signed:
            if not self.key or not self.secret:
                raise BinanceError("clé API Binance manquante dans config.yaml (binance > api_key / api_secret)")
            params["timestamp"] = int(time.time() * 1000 + self.offset)
            params["recvWindow"] = 10000
            q = urlencode(params)
            q += "&signature=" + hmac.new(self.secret.encode(), q.encode(), hashlib.sha256).hexdigest()
        else:
            q = urlencode(params)
        url = f"{self.base}{path}" + (f"?{q}" if q else "")
        for attempt in range(3):
            try:
                r = self.http.request(method, url, timeout=15)
                break
            except requests.RequestException as e:
                if attempt == 2:
                    raise BinanceError(f"Binance injoignable : {e}")
                time.sleep(2 * (attempt + 1))
        if r.status_code == 451:
            raise BinanceError("Binance refuse les connexions depuis le pays de ce serveur (choisis un serveur en Europe)")
        try:
            data = r.json()
        except ValueError:
            raise BinanceError(f"réponse inattendue de Binance (HTTP {r.status_code})")
        if r.status_code >= 400 or (isinstance(data, dict) and isinstance(data.get("code"), int) and data["code"] < 0):
            code = data.get("code") if isinstance(data, dict) else None
            msg = data.get("msg", "") if isinstance(data, dict) else str(data)
            raise BinanceError(f"{ERRORS.get(code, 'erreur Binance')} [{code}] {msg}".strip())
        return data

    def _save(self):
        self.store.set_state("binance_positions", self.positions)

    # --------------------------------------------------------------- connexion
    def connect(self):
        t = self._req("GET", "/api/v3/time")["serverTime"]
        self.offset = t - int(time.time() * 1000)
        acc = self._req("GET", "/api/v3/account", signed=True)
        if not acc.get("canTrade", True):
            raise BinanceError("cette clé API n'a pas le droit de trader : coche « Activer le trading spot »")
        perms = self._req("GET", "/sapi/v1/account/apiRestrictions", signed=True) if self.network == "live" else {}
        if perms.get("enableWithdrawals"):
            raise BinanceError("⛔ cette clé API a le droit de RETIRER de l'argent. Par sécurité, les bots refusent : "
                               "crée une clé SANS le droit de retrait.")
        return self.get_account()

    def resolve_symbols(self, wanted):
        """Garde les marchés qui existent et sont ouverts chez Binance. BTCUSD -> BTCUSDT, etc."""
        info = self._req("GET", "/api/v3/exchangeInfo", {"permissions": "SPOT"})
        live = {s["symbol"]: s for s in info["symbols"] if s.get("status") == "TRADING"}
        found, mapping, missing = [], {}, []
        for w in wanted:
            cands = [w.upper(), w.upper().replace("USD", self.quote, 1) if not w.upper().endswith(self.quote) else w.upper()]
            real = next((c for c in cands if c in live), None)
            if real:
                found.append(real)
                mapping[w] = real
                self._load_filters(live[real])
            else:
                missing.append(w)
        return found, mapping, missing

    def _load_filters(self, s):
        f = {x["filterType"]: x for x in s["filters"]}
        notional = f.get("NOTIONAL") or f.get("MIN_NOTIONAL") or {}
        self.filters[s["symbol"]] = {
            "base": s["baseAsset"], "quote": s["quoteAsset"],
            "tick": _dec(f["PRICE_FILTER"]["tickSize"]), "step": _dec(f["LOT_SIZE"]["stepSize"]),
            "min_qty": _dec(f["LOT_SIZE"]["minQty"]), "max_qty": _dec(f["LOT_SIZE"]["maxQty"]),
            "min_notional": _dec(notional.get("minNotional", "5")),
            "stop_market": "STOP_LOSS" in s.get("orderTypes", []),
        }

    def _f(self, symbol):
        if symbol not in self.filters:
            info = self._req("GET", "/api/v3/exchangeInfo", {"symbol": symbol})
            self._load_filters(info["symbols"][0])
        return self.filters[symbol]

    # ----------------------------------------------------------------- marché
    def get_bars(self, symbol, timeframe, n):
        rows = self._req("GET", "/api/v3/klines", {"symbol": symbol, "interval": TF[timeframe], "limit": min(int(n), 1000)})
        df = pd.DataFrame([r[:5] for r in rows], columns=["time", "open", "high", "low", "close"])
        df["time"] = pd.to_datetime(df["time"], unit="ms")
        for c in ("open", "high", "low", "close"):
            df[c] = df[c].astype(float)
        return df

    def _book(self, symbol):
        b = self._req("GET", "/api/v3/ticker/bookTicker", {"symbol": symbol})
        return float(b["bidPrice"]), float(b["askPrice"])

    def _free(self, asset):
        acc = self._req("GET", "/api/v3/account", {"omitZeroBalances": "true"}, signed=True)
        for b in acc["balances"]:
            if b["asset"] == asset:
                return float(b["free"]), float(b["locked"])
        return 0.0, 0.0

    def get_symbol_info(self, symbol):
        f = self._f(symbol)
        bid, ask = self._book(symbol)
        free, _ = self._free(f["quote"])
        # Sans levier : on ne peut pas acheter pour plus que l'argent disponible (marge de 2 % pour les frais).
        afford = _floor(free * 0.98 / ask, f["step"]) if ask else Decimal(0)
        vmin = max(f["min_qty"], _ceil(float(f["min_notional"]) * 1.05 / ask, f["step"]))
        return {"tick_size": float(f["tick"]), "tick_value": float(f["tick"]),  # 1 unité : 1 tick = tick_size de quote
                "volume_min": float(vmin), "volume_max": float(min(f["max_qty"], afford)),
                "volume_step": float(f["step"]), "spread": ask - bid, "digits": max(0, -f["tick"].normalize().as_tuple().exponent),
                "bid": bid, "ask": ask, "stops_level": 0, "unit": f["base"]}

    # ------------------------------------------------------------------ compte
    def get_account(self):
        free, locked = self._free(self.quote)
        eq = free + locked
        for p in self.get_positions(check=False):
            eq += p["price"] * p["volume"]
        name = {"testnet": "Binance Testnet", "demo": "Binance Démo", "live": "Binance"}[self.network]
        return {"balance": round(free + locked, 2), "equity": round(eq, 2), "currency": self.quote,
                "login": None, "name": name, "server": "Binance spot", "company": "Binance",
                "leverage": None, "is_demo": self.is_demo, "margin_free": round(free, 2)}

    def get_positions(self, check=True):
        if check:
            self._check_closed()
        out = []
        for p in self.positions:
            try:
                bid, _ = self._book(p["symbol"])
            except BinanceError:
                bid = p["entry"]
            out.append({**{k: p[k] for k in ("ticket", "symbol", "side", "volume", "entry", "sl", "tp")},
                        "price": bid, "profit": round((bid - p["entry"]) * p["volume"], 2)})
        return out

    # ------------------------------------------------------------------ ordres
    def place_order(self, symbol, side, volume, sl, tp, comment=""):
        if side != "BUY":
            return False, "en crypto « spot » on ne peut pas parier à la baisse"
        f = self._f(symbol)
        qty = _floor(volume, f["step"])
        if qty < f["min_qty"]:
            return False, "quantité trop petite pour Binance"
        try:
            o = self._req("POST", "/api/v3/order", {"symbol": symbol, "side": "BUY", "type": "MARKET",
                                                    "quantity": _s(qty), "newOrderRespType": "FULL"}, signed=True)
        except BinanceError as e:
            return False, str(e)
        got = _dec(o["executedQty"])
        spent = _dec(o["cummulativeQuoteQty"])
        fee_base = sum((_dec(x["commission"]) for x in o.get("fills", []) if x["commissionAsset"] == f["base"]), Decimal(0))
        hold = _floor(got - fee_base, f["step"])
        entry = float(spent / got) if got else float(qty)
        try:
            oco = self._protect(symbol, hold, sl, tp)
        except BinanceError as e:
            # Jamais de position sans protection : on revend tout de suite.
            try:
                self._req("POST", "/api/v3/order", {"symbol": symbol, "side": "SELL", "type": "MARKET",
                                                    "quantity": _s(hold)}, signed=True)
                return False, f"protection stop/objectif refusée ({e}) : achat annulé et revendu aussitôt"
            except BinanceError as e2:
                return False, f"⚠️ protection refusée ({e}) ET revente impossible ({e2}) : vérifie {symbol} dans l'app Binance !"
        pos = {"ticket": o["orderId"], "symbol": symbol, "side": "BUY", "volume": float(hold), "entry": entry,
               "sl": float(sl), "tp": float(tp), "oco": oco, "cost": float(spent), "ts": time.time()}
        self.positions.append(pos)
        self._save()
        return True, f"achat de {_s(hold)} {f['base']} @ {entry:.6g} {self.quote}, stop et objectif posés chez Binance"

    def _protect(self, symbol, qty, sl, tp):
        f = self._f(symbol)
        tp_p, sl_p = _floor(tp, f["tick"]), _floor(sl, f["tick"])
        params = {"symbol": symbol, "side": "SELL", "quantity": _s(qty),
                  "aboveType": "LIMIT_MAKER", "abovePrice": _s(tp_p), "belowStopPrice": _s(sl_p)}
        if f["stop_market"]:
            params["belowType"] = "STOP_LOSS"
        else:
            params.update(belowType="STOP_LOSS_LIMIT", belowPrice=_s(_floor(float(sl_p) * 0.995, f["tick"])),
                          belowTimeInForce="GTC")
        r = self._req("POST", "/api/v3/orderList/oco", params, signed=True)
        return r["orderListId"]

    def _check_closed(self):
        changed = False
        for p in list(self.positions):
            try:
                ol = self._req("GET", "/api/v3/orderList", {"orderListId": p["oco"]}, signed=True)
            except BinanceError:
                continue
            if ol.get("listOrderStatus") != "ALL_DONE":
                continue
            exit_price, why = None, "fermée à la main dans Binance"
            for o in ol.get("orders", []):
                d = self._req("GET", "/api/v3/order", {"symbol": p["symbol"], "orderId": o["orderId"]}, signed=True)
                if d["status"] == "FILLED" and float(d["executedQty"]) > 0:
                    exit_price = float(d["cummulativeQuoteQty"]) / float(d["executedQty"])
                    why = "take profit" if d["type"] == "LIMIT_MAKER" else "stop loss"
            if exit_price is None:
                exit_price = self._book(p["symbol"])[0]
            pnl = (exit_price - p["entry"]) * p["volume"]
            self.closed[p["ticket"]] = {"exit": exit_price, "pnl": round(pnl, 2), "why": why}
            self.positions.remove(p)
            changed = True
        if changed:
            self._save()

    def closed_info(self, ticket):
        return self.closed.pop(ticket, None)

    def close_all(self):
        msgs = []
        for p in list(self.positions):
            try:
                self._req("DELETE", "/api/v3/orderList", {"symbol": p["symbol"], "orderListId": p["oco"]}, signed=True)
            except BinanceError:
                pass  # déjà terminé
            try:
                f = self._f(p["symbol"])
                free, _ = self._free(f["base"])
                qty = _floor(min(free, p["volume"]), f["step"])
                o = self._req("POST", "/api/v3/order", {"symbol": p["symbol"], "side": "SELL", "type": "MARKET",
                                                        "quantity": _s(qty)}, signed=True)
                exit_price = float(o["cummulativeQuoteQty"]) / float(o["executedQty"])
                pnl = (exit_price - p["entry"]) * p["volume"]
                self.closed[p["ticket"]] = {"exit": exit_price, "pnl": round(pnl, 2), "why": "kill switch"}
                msgs.append(f"{p['symbol']} revendu ({pnl:+.2f} {self.quote})")
                self.positions.remove(p)
            except BinanceError as e:
                msgs.append(f"{p['symbol']} : revente impossible ({e})")
        self._save()
        return msgs
