"""Mémoire partagée de l'équipe : une base SQLite lue par le tableau de bord."""
import json
import sqlite3
import threading
import time

SCHEMA = """
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, ts REAL, bot TEXT, level TEXT, message TEXT);
CREATE TABLE IF NOT EXISTS signals (id INTEGER PRIMARY KEY, ts REAL, symbol TEXT, side TEXT, entry REAL,
    sl REAL, tp REAL, volume REAL, status TEXT, reason TEXT);
CREATE TABLE IF NOT EXISTS equity (id INTEGER PRIMARY KEY, ts REAL, balance REAL, equity REAL);
CREATE TABLE IF NOT EXISTS scan (id INTEGER PRIMARY KEY, ts REAL, data TEXT);
CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS control (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS chat (id INTEGER PRIMARY KEY, ts REAL, sender TEXT, recipient TEXT, kind TEXT,
    message TEXT, reply_to INTEGER, data TEXT);
CREATE TABLE IF NOT EXISTS reactions (id INTEGER PRIMARY KEY, ts REAL, chat_id INTEGER, bot TEXT, emoji TEXT);
CREATE TABLE IF NOT EXISTS trades (id INTEGER PRIMARY KEY, ts_open REAL, ts_close REAL, ticket TEXT, symbol TEXT,
    side TEXT, volume REAL, entry REAL, exit REAL, pnl REAL, why TEXT);
"""


class Storage:
    def __init__(self, path):
        self.path = path
        self.lock = threading.Lock()
        with self._conn() as c:
            c.executescript(SCHEMA)
            try:  # ancienne base : on ajoute la colonne « bot » (qui a trouvé le trade)
                c.execute("ALTER TABLE trades ADD COLUMN bot TEXT")
            except sqlite3.OperationalError:
                pass

    def _conn(self):
        c = sqlite3.connect(self.path, check_same_thread=False, timeout=10)
        c.row_factory = sqlite3.Row
        return c

    def _exec(self, sql, args=()):
        with self.lock, self._conn() as c:
            c.execute(sql, args)

    def _query(self, sql, args=()):
        with self.lock, self._conn() as c:
            return [dict(r) for r in c.execute(sql, args).fetchall()]

    # --- écriture -----------------------------------------------------
    def log(self, bot, message, level="info"):
        line = f"[{time.strftime('%H:%M:%S')}] [{bot}] {message}"
        try:
            print(line, flush=True)
        except UnicodeEncodeError:  # console Windows sans UTF-8 : on remplace les caractères spéciaux
            print(line.encode("ascii", "replace").decode(), flush=True)
        self._exec("INSERT INTO events(ts,bot,level,message) VALUES(?,?,?,?)",
                   (time.time(), bot, level, message))

    def add_signal(self, s, volume, status, reason):
        self._exec("INSERT INTO signals(ts,symbol,side,entry,sl,tp,volume,status,reason) VALUES(?,?,?,?,?,?,?,?,?)",
                   (time.time(), s["symbol"], s["side"], s["entry"], s["sl"], s["tp"], volume, status, reason))

    def add_equity(self, balance, equity):
        self._exec("INSERT INTO equity(ts,balance,equity) VALUES(?,?,?)", (time.time(), balance, equity))

    def save_scan(self, rows):
        self._exec("INSERT INTO scan(ts,data) VALUES(?,?)", (time.time(), json.dumps(rows)))

    def set_state(self, key, value):
        self._exec("INSERT OR REPLACE INTO state(key,value) VALUES(?,?)", (key, json.dumps(value)))

    def set_control(self, key, value):
        self._exec("INSERT OR REPLACE INTO control(key,value) VALUES(?,?)", (key, json.dumps(value)))

    # --- discussion entre les bots --------------------------------------
    def say(self, sender, recipient, message, kind="info", reply_to=None, data=None):
        """Un bot parle à un autre (ou à « Équipe » / « Toi »). Retourne l'id du message."""
        with self.lock, self._conn() as c:
            cur = c.execute("INSERT INTO chat(ts,sender,recipient,kind,message,reply_to,data) VALUES(?,?,?,?,?,?,?)",
                            (time.time(), sender, recipient, kind, message, reply_to,
                             json.dumps(data) if data is not None else None))
            return cur.lastrowid

    def react(self, chat_id, bot, emoji):
        if chat_id:
            self._exec("INSERT INTO reactions(ts,chat_id,bot,emoji) VALUES(?,?,?,?)", (time.time(), chat_id, bot, emoji))

    def toggle_reaction(self, chat_id, bot, emoji):
        """Ajoute ta réaction, ou l'enlève si elle y est déjà."""
        r = self._query("SELECT id FROM reactions WHERE chat_id=? AND bot=? AND emoji=?", (chat_id, bot, emoji))
        if r:
            self._exec("DELETE FROM reactions WHERE id=?", (r[0]["id"],))
        else:
            self.react(chat_id, bot, emoji)
        return not r

    def recent_chat(self, n=80):
        rows = self._query("SELECT * FROM chat ORDER BY id DESC LIMIT ?", (n,))
        if not rows:
            return []
        ids = [r["id"] for r in rows]
        reacts = self._query(f"SELECT chat_id,bot,emoji FROM reactions WHERE chat_id IN ({','.join('?' * len(ids))})", ids)
        by = {}
        for r in reacts:
            by.setdefault(r["chat_id"], []).append({"bot": r["bot"], "emoji": r["emoji"]})
        for r in rows:
            r["data"] = json.loads(r["data"]) if r["data"] else None
            r["reactions"] = by.get(r["id"], [])
        return list(reversed(rows))

    # --- trades clôturés et statistiques --------------------------------
    def add_trade(self, t):
        self._exec("INSERT INTO trades(ts_open,ts_close,ticket,symbol,side,volume,entry,exit,pnl,why,bot) "
                   "VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                   (t.get("ts_open"), time.time(), str(t.get("ticket")), t["symbol"], t["side"], t.get("volume"),
                    t.get("entry"), t.get("exit"), t["pnl"], t.get("why", ""), t.get("bot")))

    def recent_trades(self, n=50):
        return self._query("SELECT * FROM trades ORDER BY id DESC LIMIT ?", (n,))

    def stats(self):
        t = self._query("SELECT COUNT(*) n, SUM(pnl>0) wins, SUM(pnl) total, "
                        "SUM(CASE WHEN pnl>0 THEN pnl ELSE 0 END) gain, SUM(CASE WHEN pnl<0 THEN -pnl ELSE 0 END) loss, "
                        "MAX(pnl) best, MIN(pnl) worst FROM trades")[0]
        sig = {r["status"]: r["n"] for r in self._query("SELECT status, COUNT(*) n FROM signals GROUP BY status")}
        by_sym = self._query("SELECT symbol, COUNT(*) n, SUM(pnl>0) wins, ROUND(SUM(pnl),2) pnl FROM trades "
                             "GROUP BY symbol ORDER BY pnl DESC")
        by_bot = self._query("SELECT COALESCE(bot,'Analyste') bot, COUNT(*) n, SUM(pnl>0) wins, ROUND(SUM(pnl),2) pnl FROM trades "
                             "GROUP BY COALESCE(bot,'Analyste') ORDER BY pnl DESC")
        scans = self._query("SELECT COUNT(*) n FROM scan")[0]["n"]
        msgs = {r["sender"]: r["n"] for r in self._query("SELECT sender, COUNT(*) n FROM chat GROUP BY sender")}
        n = t["n"] or 0
        return {
            "trades": n, "wins": t["wins"] or 0, "win_rate": round((t["wins"] or 0) / n * 100, 1) if n else None,
            "total_pnl": round(t["total"] or 0, 2), "best": t["best"], "worst": t["worst"],
            "profit_factor": round(t["gain"] / t["loss"], 2) if t["loss"] else None,
            "signals": sum(sig.values()), "executed": sig.get("exécuté", 0), "vetoed": sig.get("rejeté", 0),
            "failed": sig.get("échec", 0), "scans": scans, "by_symbol": by_sym, "by_bot": by_bot, "messages": msgs,
        }

    # --- lecture ------------------------------------------------------
    def get_state(self, key, default=None):
        r = self._query("SELECT value FROM state WHERE key=?", (key,))
        return json.loads(r[0]["value"]) if r else default

    def get_control(self, key, default=None):
        r = self._query("SELECT value FROM control WHERE key=?", (key,))
        return json.loads(r[0]["value"]) if r else default

    def recent_events(self, n=60):
        return self._query("SELECT * FROM events ORDER BY id DESC LIMIT ?", (n,))

    def last_by_bot(self):
        return self._query("SELECT e.* FROM events e JOIN (SELECT bot, MAX(id) mid FROM events GROUP BY bot) m ON e.id = m.mid")

    def recent_signals(self, n=40):
        return self._query("SELECT * FROM signals ORDER BY id DESC LIMIT ?", (n,))

    def equity_series(self, n=500):
        return list(reversed(self._query("SELECT ts,balance,equity FROM equity ORDER BY id DESC LIMIT ?", (n,))))

    def last_scan(self):
        r = self._query("SELECT ts,data FROM scan ORDER BY id DESC LIMIT 1")
        return {"ts": r[0]["ts"], "rows": json.loads(r[0]["data"])} if r else {"ts": None, "rows": []}
