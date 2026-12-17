"""Marché simulé pour tester l'équipe sans MT5 ni argent."""
import itertools

import numpy as np
import pandas as pd

from .base import Broker

# prix de départ, taille de tick, taille de contrat, spread typique
SPECS = {
    "XAUUSD": (2650.0, 0.01, 100, 0.25),
    "XAGUSD": (31.0, 0.001, 5000, 0.03),
    "USOIL": (70.0, 0.01, 1000, 0.04),
    "UKOIL": (74.0, 0.01, 1000, 0.04),
    "XNGUSD": (3.2, 0.001, 10000, 0.006),
    "US500": (6000.0, 0.1, 1, 0.5),
    "EURUSD": (1.05, 0.00001, 100000, 0.00008),
    "BTCUSD": (98000.0, 0.01, 1, 25.0),
}


class PaperBroker(Broker):
    name = "paper"

    def __init__(self, starting_balance=10000, seed=None):
        self.rng = np.random.default_rng(seed)
        self.balance = float(starting_balance)
        self.positions = []
        self.tickets = itertools.count(1)
        self.bars = {}
        self.closed_log = []
        self.closed = {}  # ticket -> {exit, pnl, why}

    def connect(self):
        return {"balance": self.balance}

    def _spec(self, symbol):
        return SPECS.get(symbol, (100.0, 0.01, 100, 0.02))

    def _gen(self, symbol, n):
        price, _, _, _ = self._spec(symbol)
        vol = 0.0015
        closes, drift = [], 0.0
        for _ in range(n):
            if self.rng.random() < 0.02:  # changement de régime -> tendances
                drift = self.rng.normal(0, 0.0006)
            price *= np.exp(drift + self.rng.normal(0, vol))
            closes.append(price)
        return self._ohlc(closes, vol)

    def _ohlc(self, closes, vol):
        closes = np.array(closes)
        opens = np.concatenate([[closes[0]], closes[:-1]])
        wig = np.abs(self.rng.normal(0, vol / 2, len(closes))) * closes
        times = pd.date_range(end=pd.Timestamp.now().floor("min"), periods=len(closes), freq="15min")
        return pd.DataFrame({"time": times, "open": opens, "high": np.maximum(opens, closes) + wig,
                             "low": np.minimum(opens, closes) - wig, "close": closes})

    def step(self):
        """Ajoute une bougie à chaque marché puis vérifie les SL/TP."""
        for sym, df in self.bars.items():
            last = df["close"].iloc[-1]
            drift = self.rng.normal(0, 0.0004) if self.rng.random() < 0.05 else df.attrs.get("drift", 0.0)
            new = last * np.exp(drift + self.rng.normal(0, 0.0015))
            row = self._ohlc([last, new], 0.0015).iloc[[-1]]
            row["time"] = df["time"].iloc[-1] + pd.Timedelta(minutes=15)
            df = pd.concat([df, row], ignore_index=True).iloc[-1000:]
            df.attrs["drift"] = drift
            self.bars[sym] = df
        self._check_stops()

    def _price(self, symbol):
        if symbol not in self.bars:
            self.get_bars(symbol, "M15", 300)
        return float(self.bars[symbol]["close"].iloc[-1])

    def get_bars(self, symbol, timeframe, n):
        if symbol not in self.bars:
            self.bars[symbol] = self._gen(symbol, max(n, 300))
        return self.bars[symbol].tail(n).reset_index(drop=True)

    def get_symbol_info(self, symbol):
        _, tick, contract, spread = self._spec(symbol)
        p = self._price(symbol)
        return {"tick_size": tick, "tick_value": tick * contract, "volume_min": 0.01, "volume_max": 50,
                "volume_step": 0.01, "spread": spread, "digits": max(0, -int(np.floor(np.log10(tick)))),
                "bid": p - spread / 2, "ask": p + spread / 2, "stops_level": 0}

    def _pnl(self, pos, price):
        contract = self._spec(pos["symbol"])[2]
        sign = 1 if pos["side"] == "BUY" else -1
        return sign * (price - pos["entry"]) * pos["volume"] * contract

    def get_account(self):
        eq = self.balance + sum(self._pnl(p, self._price(p["symbol"])) for p in self.positions)
        return {"balance": round(self.balance, 2), "equity": round(eq, 2), "currency": "USD",
                "login": None, "name": "Simulation", "server": "Marché simulé", "company": "TradeBots",
                "leverage": 100, "is_demo": True}

    def get_positions(self):
        out = []
        for p in self.positions:
            price = self._price(p["symbol"])
            out.append({**p, "price": price, "profit": round(self._pnl(p, price), 2)})
        return out

    def place_order(self, symbol, side, volume, sl, tp, comment=""):
        info = self.get_symbol_info(symbol)
        entry = info["ask"] if side == "BUY" else info["bid"]
        t = next(self.tickets)
        self.positions.append({"ticket": t, "symbol": symbol, "side": side, "volume": volume,
                               "entry": entry, "sl": sl, "tp": tp})
        return True, f"ticket {t} @ {entry:.5g} (simulation)"

    def _close(self, pos, price, why):
        pnl = self._pnl(pos, price)
        self.balance += pnl
        self.positions.remove(pos)
        self.closed[pos["ticket"]] = {"exit": price, "pnl": round(pnl, 2), "why": why}
        self.closed_log.append(f"{pos['symbol']} #{pos['ticket']} fermée ({why}) P&L {pnl:+.2f}")

    def _check_stops(self):
        for p in list(self.positions):
            df = self.bars[p["symbol"]]
            hi, lo = df["high"].iloc[-1], df["low"].iloc[-1]
            if p["side"] == "BUY":
                if lo <= p["sl"]:
                    self._close(p, p["sl"], "stop loss")
                elif hi >= p["tp"]:
                    self._close(p, p["tp"], "take profit")
            else:
                if hi >= p["sl"]:
                    self._close(p, p["sl"], "stop loss")
                elif lo <= p["tp"]:
                    self._close(p, p["tp"], "take profit")

    def closed_info(self, ticket):
        return self.closed.pop(ticket, None)

    def pop_closed(self):
        msgs, self.closed_log[:] = list(self.closed_log), []
        return msgs

    def close_position(self, ticket, why="fermeture"):
        for p in list(self.positions):
            if p["ticket"] == ticket:
                self._close(p, self._price(p["symbol"]), why)
                return True, "fermé"
        return False, "position introuvable"

    def modify_sl(self, ticket, sl, tp):
        for p in self.positions:
            if p["ticket"] == ticket:
                p["sl"], p["tp"] = sl, tp
                return True, "ok"
        return False, "position introuvable"

    def close_all(self):
        msgs = []
        for p in list(self.positions):
            self._close(p, self._price(p["symbol"]), "kill switch")
        msgs.extend(self.pop_closed())
        return msgs
