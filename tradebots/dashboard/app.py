"""Application web (installable sur téléphone) : http://IP-DU-PC:8000"""
import hashlib
import hmac
import secrets
import socket
import time
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from pydantic import BaseModel

HERE = Path(__file__).parent


class Login(BaseModel):
    password: str


class Message(BaseModel):
    text: str


class Reaction(BaseModel):
    chat_id: int
    emoji: str


def create_app(store, cfg):
    app = FastAPI(title="TradeBots", docs_url=None, redoc_url=None)
    # L'app installée depuis GitHub Pages (ou un autre site) peut lire les bots : l'accès reste protégé par le mot de passe.
    app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET", "POST"],
                       allow_headers=["Authorization", "Content-Type"])
    password = str(cfg["dashboard"].get("password") or "")
    secret = store.get_state("secret") or secrets.token_hex(16)
    store.set_state("secret", secret)
    good_token = hmac.new(secret.encode(), password.encode(), hashlib.sha256).hexdigest()

    def auth(authorization: str = Header(default="")):
        if not password:
            return
        if not hmac.compare_digest(authorization.removeprefix("Bearer ").strip(), good_token):
            raise HTTPException(401, "mot de passe requis")

    @app.get("/", response_class=HTMLResponse)
    def index():
        return (HERE / "index.html").read_text(encoding="utf-8")

    @app.get("/manifest.json")
    def manifest():
        return FileResponse(HERE / "manifest.json", media_type="application/manifest+json")

    @app.get("/sw.js")
    def sw():
        return FileResponse(HERE / "sw.js", media_type="application/javascript")

    @app.get("/icon-192.png")
    def icon192():
        return FileResponse(HERE / "icon-192.png")

    @app.get("/icon-512.png")
    def icon512():
        return FileResponse(HERE / "icon-512.png")

    @app.post("/api/login")
    def login(body: Login):
        time.sleep(0.5)  # ralentit les essais de mot de passe
        if password and not hmac.compare_digest(body.password, password):
            store.log("Coordinateur", "Tentative de connexion refusée au tableau de bord", "warn")
            raise HTTPException(401, "mot de passe incorrect")
        return {"token": good_token}

    @app.get("/api/health")
    def health():
        """Sans mot de passe : seulement « ça marche ou pas, et pourquoi » (aucun montant, aucun identifiant)."""
        p = store.get_state("problem")
        acc = store.get_state("account", {}) or {}
        return {"ok": not p, "mode": cfg["mode"], "problem": (p or {}).get("text"), "detail": (p or {}).get("detail"),
                "server": acc.get("server"), "is_demo": acc.get("is_demo"), "cycle": store.get_state("cycle", 0),
                "why": why_no_trade(), "now": time.time()}

    def why_no_trade():
        """Pourquoi les idées ont été refusées ces 12 dernières heures (raisons regroupées, sans montants)."""
        import re as _re
        since, out, sig = time.time() - 12 * 3600, {}, 0
        for r in store.recent_signals(400):
            if (r.get("ts") or 0) < since:
                continue
            sig += 1
            key = f"{r.get('status')} {r.get('symbol')} : " + _re.sub(r"[-+]?\d[\d.,]*", "#", str(r.get("reason") or ""))[:70]
            out[key] = out.get(key, 0) + 1
        top = sorted(out.items(), key=lambda x: -x[1])[:15]
        return {"ideas_12h": sig, "top": top, "symbols": cfg.get("symbols"),
                "trades_today": sum(1 for t in store.recent_trades(100) if (t.get("ts_close") or t.get("ts_open") or 0) >= time.time() - 86400)}

    @app.get("/api/state", dependencies=[Depends(auth)])
    def state():
        return {
            "mode": cfg["mode"], "now": time.time(), "problem": (store.get_state("problem") or {}).get("text"),
            "account": store.get_state("account", {}), "positions": store.get_state("positions", []),
            "cycle": store.get_state("cycle", 0), "day": store.get_state("day", {}),
            "paused": bool(store.get_control("paused")), "daily_stop": bool(store.get_control("daily_stop")),
            "scan": store.last_scan(), "signals": store.recent_signals(), "events": store.recent_events(80),
            "equity": store.equity_series(300), "bots": store.last_by_bot(),
            "chat": store.recent_chat(120), "trades": store.recent_trades(50), "stats": store.stats(),
            "heartbeat": store.get_state("heartbeat"), "training": store.get_state("training"),
            "news": store.get_state("news", []), "econome": store.get_state("econome"), "headlines": store.get_state("headlines", []),
            "radar_alarms": store.get_state("radar_alarms", {}), "owners": store.get_state("owners", {}),
            "pos_hist": store.get_state("pos_hist", {}), "closed_hist": store.get_state("closed_hist", {}), "computer": socket.gethostname(),
            "cycle_seconds": cfg["paper_cycle_seconds"] if cfg["mode"] == "paper" else cfg["cycle_seconds"],
            "config": {"symbols": cfg["symbols"], "timeframe": cfg["timeframe"], "risk": cfg["risk"],
                       "strategy": cfg["strategy"]},
        }

    @app.post("/api/chat", dependencies=[Depends(auth)])
    def chat(body: Message):
        if not body.text.strip():
            raise HTTPException(400, "message vide")
        from bots.coordinator import answer_user
        return {"reply": answer_user(store, body.text)}

    @app.post("/api/pause", dependencies=[Depends(auth)])
    def pause():
        store.set_control("paused", True)
        store.log("Toi", "Pause demandée depuis l'application")
        store.say("Coordinateur", "Équipe", "Le patron demande une pause. Tout le monde s'arrête, les positions gardent leurs SL/TP.")
        return {"ok": True}

    @app.post("/api/test", dependencies=[Depends(auth)])
    def test():
        if cfg["mode"] not in ("paper", "mt5_demo", "binance_demo"):
            raise HTTPException(400, "trade d'essai réservé aux comptes démo")
        store.set_control("test_trade", True)
        store.log("Toi", "Trade d'essai demandé depuis l'application")
        return {"ok": True}

    @app.post("/api/resume", dependencies=[Depends(auth)])
    def resume():
        store.set_control("paused", False)
        store.set_control("daily_stop", False)
        store.log("Toi", "Reprise demandée depuis l'application")
        store.say("Coordinateur", "Équipe", "On reprend ! Scanner, relance la recherche.")
        return {"ok": True}

    @app.post("/api/kill", dependencies=[Depends(auth)])
    def kill():
        store.set_control("close_all", True)
        store.log("Toi", "TOUT FERMER demandé depuis l'application", "error")
        return {"ok": True}

    @app.post("/api/react", dependencies=[Depends(auth)])
    def react(body: Reaction):
        if not body.emoji or len(body.emoji) > 8:
            raise HTTPException(400, "réaction invalide")
        return {"added": store.toggle_reaction(body.chat_id, "Toi", body.emoji)}

    return app
