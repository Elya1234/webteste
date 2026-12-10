"""Interface commune : les bots parlent au broker toujours de la même façon."""


class Broker:
    name = "base"

    def connect(self): ...
    def shutdown(self): ...
    def step(self): """Avance le marché simulé (paper uniquement)."""

    def get_bars(self, symbol, timeframe, n):
        """DataFrame avec colonnes time, open, high, low, close."""
        raise NotImplementedError

    def get_symbol_info(self, symbol):
        """dict: tick_size, tick_value, volume_min, volume_max, volume_step, spread, digits"""
        raise NotImplementedError

    def get_account(self):
        """dict: balance, equity, currency"""
        raise NotImplementedError

    def get_positions(self):
        """liste de dict: ticket, symbol, side, volume, entry, sl, tp, price, profit"""
        raise NotImplementedError

    def place_order(self, symbol, side, volume, sl, tp, comment=""):
        """Retourne (ok: bool, message: str)"""
        raise NotImplementedError

    def close_all(self):
        raise NotImplementedError
