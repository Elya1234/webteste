"""Affiche l'état de la vérification Apple (lecture seule, ne modifie rien).

Usage : python3 asc_statut.py <AuthKey.p8> <KEY_ID> <ISSUER_ID>
"""
import json, os, sys, time, urllib.request

import jwt

P8, KID, ISS = sys.argv[1:4]
API = "https://api.appstoreconnect.apple.com"
now = int(time.time())
TOK = jwt.encode({"iss": ISS, "iat": now, "exp": now + 1100, "aud": "appstoreconnect-v1"},
                 open(P8).read(), algorithm="ES256", headers={"kid": KID, "typ": "JWT"})


def get(path):
    req = urllib.request.Request(API + path, headers={"Authorization": "Bearer " + TOK})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read())


app = get("/v1/apps?filter[bundleId]=fr.bethchalom.app")["data"][0]
lines = [f"App : {app['attributes']['name']} ({app['id']})"]
for v in get(f"/v1/apps/{app['id']}/appStoreVersions?limit=5")["data"]:
    a = v["attributes"]
    lines.append(f"Version {a['versionString']} : appStoreState={a.get('appStoreState')} "
                 f"appVersionState={a.get('appVersionState')} releaseType={a.get('releaseType')} "
                 f"créée={a.get('createdDate')}")
try:
    for s in get(f"/v1/apps/{app['id']}/reviewSubmissions?limit=5")["data"]:
        a = s["attributes"]
        lines.append(f"Soumission : state={a.get('state')} envoyée={a.get('submittedDate')}")
except Exception as e:  # noqa: BLE001
    lines.append(f"Soumissions : illisibles ({e})")
out = "\n".join(lines)
print(out)
summary = os.environ.get("GITHUB_STEP_SUMMARY")
if summary:
    open(summary, "a").write("```\n" + out + "\n```\n")
