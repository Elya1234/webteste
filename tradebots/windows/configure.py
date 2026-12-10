"""Écrit les réponses de l'installateur dans config.yaml (en gardant les commentaires).
Les valeurs arrivent par variables d'environnement TB_* pour éviter tout souci de guillemets."""
import json
import os
import re
import sys
from pathlib import Path

path = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "config.yaml")
text = path.read_text(encoding="utf-8")


def setkey(text, section, key, value):
    """Remplace « key: ... » (dans la section donnée, ou au premier niveau si section vaut None)."""
    lines, cur = text.split("\n"), None
    for i, line in enumerate(lines):
        m = re.match(r"^(\w+):", line)
        if m:
            cur = m.group(1)
        indent = "  " if section else ""
        if (cur == section or (section is None and line.startswith(key + ":"))) and re.match(rf"^{indent}{key}:", line):
            comment = re.search(r"\s+#.*$", line)
            lines[i] = f"{indent}{key}: {value}" + (comment.group(0) if comment else "")
            return "\n".join(lines)
    raise SystemExit(f"Clé introuvable dans config.yaml : {section}.{key}")


env = os.environ.get
if env("TB_MODE"):
    text = setkey(text, None, "mode", env("TB_MODE"))
    text = setkey(text, None, "confirm_live", "true" if env("TB_MODE") == "mt5_live" else "false")
if env("TB_LOGIN"):
    text = setkey(text, "mt5", "login", int(env("TB_LOGIN")))
if env("TB_PASSWORD") is not None and env("TB_LOGIN"):
    text = setkey(text, "mt5", "password", json.dumps(env("TB_PASSWORD"), ensure_ascii=False))
if env("TB_SERVER"):
    text = setkey(text, "mt5", "server", json.dumps(env("TB_SERVER"), ensure_ascii=False))
if env("TB_APP_PASSWORD"):
    text = setkey(text, "dashboard", "password", json.dumps(env("TB_APP_PASSWORD"), ensure_ascii=False))
path.write_text(text, encoding="utf-8")
print("config.yaml mis à jour.")
