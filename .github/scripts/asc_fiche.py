"""Remplit la fiche App Store de l'application via l'API App Store Connect.

Textes, catégories, classification par âge, prix (gratuit), pays (tous sauf la Chine),
captures d'écran, build, droits sur le contenu. Chaque étape est indépendante : une étape
refusée par Apple est signalée et les autres continuent. Ce que l'API ne permet pas
(« Confidentialité de l'app », contact pour la vérification) est listé à la fin.

Usage : python3 asc_fiche.py <AuthKey.p8> <KEY_ID> <ISSUER_ID> <dossier_captures>
"""
import hashlib, json, os, sys, time, urllib.error, urllib.request

import jwt

P8, KID, ISS, SHOTS = sys.argv[1:5]
BUNDLE = "fr.bethchalom.app"
API = "https://api.appstoreconnect.apple.com"
SITE = "https://bethchalom.corpushovdjo.com/app/"
PRIVACY = SITE + "confidentialite.html"

SUBTITLE = "Offices, zmanim et Siddour"
PROMO = "Les horaires de la synagogue, les zmanim du jour, le Siddour séfarade et le calendrier juif, toujours à jour."
KEYWORDS = "synagogue,zmanim,siddour,chabbat,horaires,offices,calendrier juif,halakha,paracha,juif"
DESCRIPTION = """L'application de la synagogue Beth Chalom (Paris) : toute la vie de la communauté dans votre poche.

• Horaires des offices : Chaharit, Minha, Arvit, avec le prochain office et son compte à rebours
• Zmanim du jour, calculés pour Paris : Hanetz, fin du Chema, Chkia, Tsét HaKokhavim et bien d'autres
• Chabbat : paracha de la semaine, heures d'entrée et de sortie
• Siddour séfarade (Edot HaMizrah), lisible même sans Internet
• Calendrier juif : fêtes, Roch Hodech, jeûnes, avec la date hébraïque
• Halakha Yomit et Daf Hayomi du jour
• Annonces de la synagogue

Les horaires sont les mêmes que sur l'écran de la synagogue et se mettent à jour automatiquement.
Aucun compte n'est nécessaire, aucune donnée n'est collectée."""
NOTES = ("L'application affiche les horaires et les zmanim de la synagogue Beth Chalom (Paris), le Siddour, "
         "le calendrier juif et l'étude du jour. Aucun compte, aucun paiement, aucune donnée collectée.")

ok, ko, todo = [], [], []


def token():
    now = int(time.time())
    return jwt.encode({"iss": ISS, "iat": now, "exp": now + 1100, "aud": "appstoreconnect-v1"},
                      open(P8).read(), algorithm="ES256", headers={"kid": KID, "typ": "JWT"})


TOK = token()


def call(method, path, body=None):
    url = path if path.startswith("http") else API + path
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={
        "Authorization": "Bearer " + TOK, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        msg = e.read().decode()
        try:
            msg = "; ".join(x.get("detail") or x.get("title", "") for x in json.loads(msg).get("errors", []))
        except Exception:
            pass
        raise RuntimeError("HTTP %s %s %s : %s" % (e.code, method, path.split("?")[0], msg[:500]))


def step(name):
    def deco(f):
        try:
            r = f()
            ok.append(name + (" : " + r if isinstance(r, str) else ""))
        except Exception as e:  # noqa: BLE001 — on continue avec les autres étapes
            ko.append("%s → %s" % (name, e))
        return f
    return deco


app = call("GET", "/v1/apps?filter[bundleId]=" + BUNDLE)["data"][0]
APP = app["id"]
print("App :", app["attributes"]["name"], APP, "langue principale :", app["attributes"].get("primaryLocale"))

infos = call("GET", "/v1/apps/%s/appInfos" % APP)["data"]
INFO = next((i for i in infos if i["attributes"].get("appStoreState", i["attributes"].get("state")) not in
             ("READY_FOR_SALE", "READY_FOR_DISTRIBUTION")), infos[0])["id"]

vers = call("GET", "/v1/apps/%s/appStoreVersions?filter[platform]=IOS" % APP)["data"]
ver = next((v for v in vers if v["attributes"]["appStoreState"] in
            ("PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED")), None)
if not ver:
    ver = call("POST", "/v1/appStoreVersions", {"data": {"type": "appStoreVersions",
               "attributes": {"platform": "IOS", "versionString": "1.0"},
               "relationships": {"app": {"data": {"type": "apps", "id": APP}}}}})["data"]
VER = ver["id"]
print("Version :", ver["attributes"]["versionString"], ver["attributes"]["appStoreState"])


@step("Catégories (Style de vie, Référence)")
def _():
    call("PATCH", "/v1/appInfos/" + INFO, {"data": {"type": "appInfos", "id": INFO, "relationships": {
        "primaryCategory": {"data": {"type": "appCategories", "id": "LIFESTYLE"}},
        "secondaryCategory": {"data": {"type": "appCategories", "id": "REFERENCE"}}}}})


@step("Sous-titre et adresse de confidentialité")
def _():
    locs = call("GET", "/v1/appInfos/%s/appInfoLocalizations" % INFO)["data"]
    for l in locs:
        call("PATCH", "/v1/appInfoLocalizations/" + l["id"], {"data": {"type": "appInfoLocalizations", "id": l["id"],
             "attributes": {"subtitle": SUBTITLE, "privacyPolicyUrl": PRIVACY}}})
    return ", ".join(l["attributes"]["locale"] for l in locs)


BOOL_KEYS = {"gambling", "unrestrictedWebAccess", "lootBox", "advertising", "ageAssurance", "healthOrWellnessTopics",
             "messagingAndChat", "parentalControls", "userGeneratedContent", "seventeenPlus", "gamblingAndContests",
             "datingAndRelationships", "sharedLocation", "socialMedia", "socialMediaAgeRestricted"}
SKIP_KEYS = {"kidsAgeBand", "ageRatingOverride", "ageRatingOverrideV2", "koreaAgeRatingOverride",
             "developerAgeRatingInfoUrl", "gracRatingClassificationNumber"}


@step("Classification par âge (aucun contenu sensible → 4+)")
def _():
    a = call("GET", "/v1/appInfos/%s/ageRatingDeclaration" % INFO)["data"]
    attrs = {}
    for k, v in a["attributes"].items():
        if k in SKIP_KEYS:
            continue
        attrs[k] = False if (isinstance(v, bool) or (v is None and k in BOOL_KEYS)) else "NONE"
    print("Âge, valeurs actuelles :", json.dumps(a["attributes"]))
    try:
        call("PATCH", "/v1/ageRatingDeclarations/" + a["id"], {"data": {"type": "ageRatingDeclarations", "id": a["id"], "attributes": attrs}})
    except RuntimeError as first:
        print("Âge, refus groupé :", first)
        # une clé inconnue fait tout refuser : on réessaie clé par clé
        bad = []
        for k, v in attrs.items():
            try:
                call("PATCH", "/v1/ageRatingDeclarations/" + a["id"], {"data": {"type": "ageRatingDeclarations", "id": a["id"], "attributes": {k: v}}})
            except RuntimeError as e:
                bad.append(k)
                if len(bad) == 1:
                    print("Âge, premier refus :", e)
        if bad:
            raise RuntimeError("questions non remplies : " + ", ".join(bad))


@step("Droits sur le contenu (textes libres de droits : Sefaria, Hebcal)")
def _():
    call("PATCH", "/v1/apps/" + APP, {"data": {"type": "apps", "id": APP,
         "attributes": {"contentRightsDeclaration": "USES_THIRD_PARTY_CONTENT"}}})


@step("Droits d'auteur")
def _():
    call("PATCH", "/v1/appStoreVersions/" + VER, {"data": {"type": "appStoreVersions", "id": VER,
         "attributes": {"copyright": "© 2026 Beth Chalom"}}})


@step("Description, mots-clés, assistance")
def _():
    locs = call("GET", "/v1/appStoreVersions/%s/appStoreVersionLocalizations" % VER)["data"]
    for l in locs:
        call("PATCH", "/v1/appStoreVersionLocalizations/" + l["id"], {"data": {"type": "appStoreVersionLocalizations", "id": l["id"],
             "attributes": {"description": DESCRIPTION, "keywords": KEYWORDS, "promotionalText": PROMO,
                            "supportUrl": SITE, "marketingUrl": SITE}}})
    return ", ".join(l["attributes"]["locale"] for l in locs)


def upload_shots(folder, dtype):
    files = sorted(f for f in os.listdir(folder) if f.endswith(".png"))
    n = 0
    for l in call("GET", "/v1/appStoreVersions/%s/appStoreVersionLocalizations" % VER)["data"]:
        sets = call("GET", "/v1/appStoreVersionLocalizations/%s/appScreenshotSets" % l["id"])["data"]
        s = next((x for x in sets if x["attributes"]["screenshotDisplayType"] == dtype), None)
        if not s:
            s = call("POST", "/v1/appScreenshotSets", {"data": {"type": "appScreenshotSets",
                     "attributes": {"screenshotDisplayType": dtype},
                     "relationships": {"appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": l["id"]}}}}})["data"]
        for old in call("GET", "/v1/appScreenshotSets/%s/appScreenshots" % s["id"])["data"]:
            call("DELETE", "/v1/appScreenshots/" + old["id"])
        for f in files:
            blob = open(os.path.join(folder, f), "rb").read()
            r = call("POST", "/v1/appScreenshots", {"data": {"type": "appScreenshots",
                     "attributes": {"fileName": f, "fileSize": len(blob)},
                     "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": s["id"]}}}}})["data"]
            for op in r["attributes"]["uploadOperations"]:
                chunk = blob[op["offset"]:op["offset"] + op["length"]]
                req = urllib.request.Request(op["url"], data=chunk, method=op["method"],
                                             headers={h["name"]: h["value"] for h in op["requestHeaders"]})
                urllib.request.urlopen(req).read()
            call("PATCH", "/v1/appScreenshots/" + r["id"], {"data": {"type": "appScreenshots", "id": r["id"],
                 "attributes": {"uploaded": True, "sourceFileChecksum": hashlib.md5(blob).hexdigest()}}})
            n += 1
    return "%d image(s)" % n


@step("Captures d'écran iPhone")
def _():
    return upload_shots(SHOTS, "APP_IPHONE_67")


@step("Captures d'écran iPad 13 pouces")
def _():
    return upload_shots(os.path.join(os.path.dirname(SHOTS.rstrip("/")), "ipad"), "APP_IPAD_PRO_3GEN_129")


@step("Build rattaché à la version")
def _():
    builds = call("GET", "/v1/builds?filter[app]=%s&filter[processingState]=VALID&sort=-uploadedDate&limit=1" % APP)["data"]
    if not builds:
        raise RuntimeError("aucun build prêt chez Apple")
    b = builds[0]
    call("PATCH", "/v1/appStoreVersions/%s/relationships/build" % VER, {"data": {"type": "builds", "id": b["id"]}})
    return "build " + b["attributes"]["version"]


@step("Prix : gratuit")
def _():
    pts = call("GET", "/v1/apps/%s/appPricePoints?filter[territory]=USA&limit=200" % APP)["data"]
    free = next(p for p in pts if float(p["attributes"]["customerPrice"]) == 0)
    call("POST", "/v1/appPriceSchedules", {
        "data": {"type": "appPriceSchedules", "relationships": {
            "app": {"data": {"type": "apps", "id": APP}},
            "baseTerritory": {"data": {"type": "territories", "id": "USA"}},
            "manualPrices": {"data": [{"type": "appPrices", "id": "${p0}"}]}}},
        "included": [{"type": "appPrices", "id": "${p0}", "attributes": {"startDate": None},
                      "relationships": {"appPricePoint": {"data": {"type": "appPricePoints", "id": free["id"]}}}}]})


@step("Pays : tous sauf la Chine continentale")
def _():
    terrs, url = [], "/v1/territories?limit=200"
    while url:
        r = call("GET", url)
        terrs += [t["id"] for t in r["data"]]
        url = r.get("links", {}).get("next")
    inc = [{"type": "territoryAvailabilities", "id": "${t%s}" % t, "attributes": {"available": t != "CHN"},
            "relationships": {"territory": {"data": {"type": "territories", "id": t}}}} for t in terrs]
    try:
        cur = call("GET", "/v1/apps/%s/appAvailabilityV2" % APP)["data"]
    except RuntimeError:
        cur = None
    if cur:
        url = "/v2/appAvailabilities/%s/territoryAvailabilities?limit=200&include=territory" % cur["id"]
        while url:
            r = call("GET", url)
            for ta in r["data"]:
                t = ta["relationships"]["territory"]["data"]["id"]
                if t == "CHN" and ta["attributes"].get("available"):
                    call("PATCH", "/v1/territoryAvailabilities/" + ta["id"], {"data": {"type": "territoryAvailabilities", "id": ta["id"], "attributes": {"available": False}}})
            url = r.get("links", {}).get("next")
        return "déjà configurés, Chine retirée"
    call("POST", "/v2/appAvailabilities", {
        "data": {"type": "appAvailabilities", "attributes": {"availableInNewTerritories": True}, "relationships": {
            "app": {"data": {"type": "apps", "id": APP}},
            "territoryAvailabilities": {"data": [{"type": "territoryAvailabilities", "id": i["id"]} for i in inc]}}},
        "included": inc})
    return "%d pays" % (len(terrs) - 1)


@step("Informations pour la vérification (remarques, sans compte de démo)")
def _():
    try:
        d = call("GET", "/v1/appStoreVersions/%s/appStoreReviewDetail" % VER)["data"]
    except RuntimeError:
        d = None
    attrs = {"demoAccountRequired": False, "notes": NOTES, "contactEmail": "hovadia26@gmail.com"}
    if d:
        call("PATCH", "/v1/appStoreReviewDetails/" + d["id"], {"data": {"type": "appStoreReviewDetails", "id": d["id"], "attributes": attrs}})
        a = d["attributes"]
    else:
        call("POST", "/v1/appStoreReviewDetails", {"data": {"type": "appStoreReviewDetails", "attributes": attrs,
             "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": VER}}}}})
        a = {}
    if not (a.get("contactFirstName") and a.get("contactLastName") and a.get("contactPhone")):
        todo.append("Informations pour la vérification : prénom, nom et téléphone du contact")


todo.insert(0, "Confidentialité de l'app : « Non, nous ne collectons pas de données » puis Publier")

print("\n=== FAIT ===")
for x in ok:
    print("✅", x)
print("\n=== REFUSÉ PAR APPLE ===" if ko else "\n(aucun refus)")
for x in ko:
    print("❌", x)
print("\n=== À FAIRE À LA MAIN (l'API d'Apple ne le permet pas) ===")
for x in todo:
    print("👉", x)
summary = os.environ.get("GITHUB_STEP_SUMMARY")
if summary:
    with open(summary, "a") as fh:
        fh.write("## Fiche App Store\n\n" + "\n".join("- ✅ " + x for x in ok) + "\n" +
                 "\n".join("- ❌ " + x for x in ko) + "\n\n**À faire à la main :**\n\n" +
                 "\n".join("- 👉 " + x for x in todo) + "\n")
