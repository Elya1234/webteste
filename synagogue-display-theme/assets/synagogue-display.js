/* Synagogue Display — version thème Shopify.
 * Port de components/Display.tsx + lib/*.ts : aucun serveur nécessaire, Hebcal est appelé
 * directement depuis le navigateur (API publique avec CORS). Les réglages viennent de
 * l'éditeur de thème Shopify (= l'administration) et sont injectés dans #sd-config. */
(function () {
  "use strict";
  // version de ce fichier (lien « …synagogue-display.js?v=… ») : sert à savoir si une nouvelle version est en ligne
  var MY_VERSION = ((document.currentScript && document.currentScript.src || "").match(/[?&]v=([^&]+)/) || [])[1] || "";
  var LOADED_AT = Date.now();
  var BASE = "https://www.hebcal.com";
  var BASE_CFG = JSON.parse(document.getElementById("sd-config").textContent);
  // Réglages : ceux du thème Shopify, remplacés par ceux de la base partagée (Google) modifiés depuis
  // la page d'administration. Les anciens réglages enregistrés sur un seul appareil sont effacés.
  try { localStorage.removeItem("sd.override.v1"); } catch (e) { /* mode privé */ }
  if (/sd=/.test(window.location.hash)) history.replaceState(null, "", window.location.pathname + window.location.search);
  var K_REMOTE = "sd.remote.v1";
  var SHARED_KEYS = ["name", "nameHe", "geonameid", "cityLabel", "elevation", "candleMinutes", "havdalah", "validatedByRav",
    "showSeconds", "showCountdown", "dedication", "dedicationNames", "footerLeft", "footerRight", "prayers", "announcements", "zmanim", "sponsor", "sponsorContact", "background", "reloadTimes", "reloadEvery", "hanoukaMode", "zmanimSource", "dedicationsExtra", "dedicationStyle", "dedicationSeconds", "dedicationMainSeconds"];
  function withShared(base, rs) {
    var c = Object.assign({}, base);
    if (!rs) return c;
    SHARED_KEYS.forEach(function (k) { if (rs[k] !== undefined && rs[k] !== null) c[k] = rs[k]; });
    if (rs.useSchedule === false) c.scheduleUrl = "";
    return c;
  }
  var remoteSettings = null;
  try { remoteSettings = BASE_CFG.remoteUrl ? JSON.parse(localStorage.getItem(K_REMOTE) || "null") : null; } catch (e) { remoteSettings = null; }
  var CFG = withShared(BASE_CFG, remoteSettings);
  var root = document.getElementById("sd-root");
  var HDate = window.HebcalCore && window.HebcalCore.HDate;

  /* ───────── Catalogue des Zmanim (lib/methods.ts) ───────── */
  function addMin(iso, m) { return iso ? new Date(new Date(iso).getTime() + m * 60000).toISOString() : null; }
  function shaaZmanitMin(t) { return t.sunrise && t.sunset ? (+new Date(t.sunset) - +new Date(t.sunrise)) / 60000 / 12 : null; }
  var DERIVE = {
    chatzot30: function (t) { return addMin(t.chatzot, 30); },
    rt72z: function (t) { var m = shaaZmanitMin(t); return m ? addMin(t.sunset, 72 * m / 60) : null; }
  };
  var CATALOG = {
    alot: { fr: "Alot HaShahar", he: "עלות השחר", m: { "alot16.1": "alotHaShachar", alot_bht: "alosBaalHatanya" } },
    misheyakir: { short: "Talit & Téfilines", he: "משיכיר", m: { "mish11.5": "misheyakir", "mish10.2": "misheyakirMachmir" } },
    sunrise: { fr: "Hanetz HaHama", he: "הנץ החמה", m: { sunrise: "sunrise" } },
    shemaMGA: { short: 'Sof Zman Shema M"A', he: "סוף זמן שמע מג״א", m: { "mga16.1": "sofZmanShmaMGA16Point1", mga72: "sofZmanShmaMGA", "mga19.8": "sofZmanShmaMGA19Point8" } },
    shemaGRA: { short: 'Sof Zman Shema GR"A', he: "סוף זמן שמע גר״א", m: { gra: "sofZmanShma", bht: "sofZmanShmaBaalHatanya" } },
    tefilaMGA: { short: 'Sof Zman Tefila M"A', he: "סוף זמן תפילה מג״א", m: { "mga16.1": "sofZmanTfillaMGA16Point1", mga72: "sofZmanTfillaMGA", "mga19.8": "sofZmanTfillaMGA19Point8" } },
    tefilaGRA: { short: 'Sof Zman Tefila GR"A', he: "סוף זמן תפילה גר״א", m: { gra: "sofZmanTfilla", bht: "sofZmanTfilaBaalHatanya" } },
    chatzot: { fr: "Hatsot HaYom", he: "חצות היום", m: { chatzot: "chatzot" } },
    minchaG: { fr: "Minha Guedola", he: "מנחה גדולה", m: { gra: "minchaGedola", mga: "minchaGedolaMGA", chatzot30: null } },
    minchaK: { fr: "Minha Ketana", he: "מנחה קטנה", m: { gra: "minchaKetana", mga: "minchaKetanaMGA" } },
    plag: { fr: "Plag HaMinha", he: "פלג המנחה", m: { gra: "plagHaMincha", bht: "plagHaminchaBaalHatanya" } },
    sunset: { fr: "Shkiat HaHama", he: "שקיעת החמה", m: { sunset: "sunset" } },
    tzeit: { fr: "Tzeit HaKokhavim", he: "צאת הכוכבים", m: { "deg7.083": "tzeit7083deg", "deg8.5": "tzeit85deg", min42: "tzeit42min", min50: "tzeit50min", min72: "tzeit72min" } },
    rt: { fr: "Rabbenou Tam", he: "רבנו תם", m: { rt72: "tzeit72min", rt72z: null } },
    chatzotNight: { fr: "Hatsot Laila", he: "חצות הלילה", m: { chatzotNight: "chatzotNight" } }
  };
  /* Calcul « Torah-Box » : mêmes méthodes et mêmes arrondis que les horaires de Torah-Box (vérifiés sur 4 dates
     de l'année : 63 heures sur 68 identiques à la minute, les autres à 1 minute). Calculé ici, sans site extérieur.
     Aube 16,1° · Talit 11° · Chéma et Téfila M"A 16,1° et GR"A · Min'ha Guédola = la plus tardive de GR"A et Hatsot + 30 min ·
     Tsèt haKokhavim 8° · Rabbénou Tam 16,1° · Sortie de Chabbat 8,5° · bougies 18 min avant le coucher.
     Arrondi « à la prudence » : débuts à la minute supérieure, fins (Chéma, Téfila, coucher, bougies) à la minute inférieure. */
  var tbCache = {};
  function tbDay(date) {
    var HC = window.HebcalCore, loc = state.bundle && state.bundle.location;
    if (!HC || !HC.Zmanim || !loc || loc.latitude == null || !date) return null;
    var key = date + "|" + loc.latitude + "|" + loc.longitude;
    if (tbCache[key]) return tbCache[key];
    var p = date.split("-").map(Number);
    var z = new HC.Zmanim(new HC.GeoLocation(loc.city || "", loc.latitude, loc.longitude, 0, loc.tzid), new Date(p[0], p[1] - 1, p[2], 12), false);
    var r = function (d, mode) { return d && !isNaN(d) ? new Date(Math[mode || "ceil"](d.getTime() / 60000) * 60000).toISOString() : null; };
    var add = function (d, m) { return new Date(d.getTime() + m * 60000); };
    var mg = z.minchaGedola(), m30 = add(z.chatzot(), 30);
    return (tbCache[key] = {
      alot: r(z.alotHaShachar()), misheyakir: r(z.timeAtAngle(11, true)), sunrise: r(z.sunrise(), "round"),
      shemaMGA: r(z.sofZmanShmaMGA16Point1(), "floor"), shemaGRA: r(z.sofZmanShma(), "floor"),
      tefilaMGA: r(z.sofZmanTfillaMGA16Point1(), "floor"), tefilaGRA: r(z.sofZmanTfilla(), "floor"),
      chatzot: r(z.chatzot(), "round"), minchaG: r(mg > m30 ? mg : m30), minchaK: r(z.minchaKetana()), plag: r(z.plagHaMincha()),
      sunset: r(z.sunset(), "floor"), tzeit: r(z.tzeit(8)), rt: r(z.tzeit(16.1)), chatzotNight: r(z.chatzotNight(), "round"),
      candles: r(add(z.sunset(), -Number(CFG.candleMinutes || 18)), "floor"), havdalah: r(z.tzeit(8.5))
    });
  }
  var torahBox = function () { return CFG.zmanimSource !== "hebcal"; };
  function resolveZman(t, id, method) {
    var def = CATALOG[id];
    if (!t || !def) return null;
    if (torahBox()) { var tb = tbDay(String(t.sunrise || t.chatzot || "").slice(0, 10)); if (tb && tb[id]) return tb[id]; }
    if (!(method in def.m)) method = Object.keys(def.m)[0];
    if (DERIVE[method] && def.m[method] === null) return DERIVE[method](t);
    return t[def.m[method]] || null;
  }

  /* Fenêtre de chaque office : début et fin permis (méthodes choisies pour les zmanim de l'écran) */
  function zMethod(id) { var z = (CFG.zmanim || []).find(function (x) { return x.id === id; }); return z ? z.method : ""; }
  // Chaharit : Talit & Téfilines → fin de la Tefila (GR"A) ; Minha : Minha Guedola → Chkia ; Arvit : Plag HaMinha → Hatsot
  var WINDOWS = { chaharit: ["misheyakir", "tefilaGRA"], minha: ["minchaG", "sunset"], arvit: ["plag", "chatzotNight"] };
  function officeWindow(key, t, tz) {
    var w = WINDOWS[key]; if (!w || !t) return "";
    var a = resolveZman(t, w[0], zMethod(w[0]));
    if (key === "arvit") return a ? "Permis dès " + hm(a, tz) : ""; // Arvit : pas d'heure de fin affichée
    var b = resolveZman(t, w[1], zMethod(w[1]));
    return a && b ? "Permis de " + hm(a, tz) + " à " + hm(b, tz) : "";
  }
  function windowKey(label) {
    var l = String(label || "").toLowerCase();
    if (l.indexOf("-") >= 0 || l.indexOf("\u2011") >= 0) return "";
    return /chaharit|shacharit|cha?harit/.test(l) ? "chaharit" : /minh?a/.test(l) ? "minha" : /arvit|maariv/.test(l) ? "arvit" : "";
  }

  /* ───────── Dates & fuseaux (lib/hebcal.ts, lib/format.ts) ───────── */
  function todayIn(tz, d) { return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d || new Date()); }
  function addDays(ymd, n) { var d = new Date(ymd + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function hm(iso, tz) { return iso ? new Intl.DateTimeFormat("fr-FR", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso)) : "—"; }
  function nowParts(tz, d) {
    var p = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(d);
    var g = function (t) { return Number(p.find(function (x) { return x.type === t; }).value); };
    return { h: g("hour") % 24, m: g("minute"), s: g("second") };
  }
  function weekdayIn(tz, d) { return { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(d)]; }
  function frenchDate(tz, d) { return new Intl.DateTimeFormat("fr-FR", { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d); }
  function wdName(iso, tz) { return new Intl.DateTimeFormat("fr-FR", { timeZone: tz, weekday: "long" }).format(new Date(iso)); }

  /* Le jour hébraïque change au coucher du soleil Hebcal ; sans coucher connu, aucun changement n'est deviné. */
  function hebrewDate(tz, now, times) {
    if (!HDate) return { fr: "", he: "" };
    var p = todayIn(tz, now).split("-").map(Number);
    var hd = new HDate(new Date(Date.UTC(p[0], p[1] - 1, p[2], 12)));
    if (times && times.sunset && now >= new Date(times.sunset)) hd = hd.next();
    return { fr: hd.getDate() + " " + hd.getMonthName() + " " + hd.getFullYear(), he: hd.render("he-x-nonikud").replace(",", "") };
  }

  function upcoming(cal, tz, now) {
    var today = todayIn(tz, now);
    var ymd = function (i) { return i.date.slice(0, 10); };
    var future = cal.filter(function (i) { return ymd(i) >= today; }).sort(function (a, b) { return a.date.localeCompare(b.date); });
    var nextOf = function (cat) { return future.find(function (i) { return i.category === cat && ((cat !== "candles" && cat !== "havdalah") || new Date(i.date) >= now); }); };
    return {
      parasha: nextOf("parashat"), candles: nextOf("candles"), havdalah: nextOf("havdalah"),
      roshChodesh: future.find(function (i) { return i.category === "roshchodesh"; }),
      holidays: future.filter(function (i) { return i.category === "holiday" && ymd(i) <= addDays(today, 30); }).slice(0, 3)
    };
  }

  /* ───────── Hebcal : 30 jours en une requête + calendrier, cache local ───────── */
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function getJson(url, tries) {
    tries = tries || 3;
    var attempt = function (i) {
      return fetch(url, { headers: { Accept: "application/json" }, cache: "no-store" }).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      }).catch(function (e) { if (i + 1 >= tries) throw e; return sleep(800 * (i + 1)).then(function () { return attempt(i + 1); }); });
    };
    return attempt(0);
  }
  function locParams() { return "geonameid=" + CFG.geonameid + (CFG.elevation ? "&ue=on" : ""); }

  var cacheKey = "sd.bundle.v2." + [CFG.geonameid, CFG.candleMinutes, CFG.havdalah, CFG.elevation].join("|");
  var read = function (k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } };
  var write = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* quota / mode privé */ } };

  function buildBundle() {
    var tzGuess = (state.bundle && state.bundle.location.tzid) || "UTC";
    var start = todayIn(tzGuess);
    // la 1re requête fournit le fuseau exact de la synagogue ; on recale "aujourd'hui" dessus
    return getJson(BASE + "/zmanim?cfg=json&" + locParams() + "&start=" + addDays(start, -1) + "&end=" + addDays(start, 30)).then(function (z) {
      var loc = z.location, days = {};
      Object.keys(z.times || {}).forEach(function (key) {
        var byDay = z.times[key];
        Object.keys(byDay).forEach(function (d) { (days[d] = days[d] || {})[key] = byDay[d]; });
      });
      var s = todayIn(loc.tzid);
      var hv = CFG.havdalah ? "&m=" + CFG.havdalah : "";
      var url = BASE + "/hebcal?v=1&cfg=json&maj=on&min=on&mod=on&nx=on&mf=on&ss=on&s=on&c=on&M=on&i=off&lg=fr" +
        "&b=" + CFG.candleMinutes + hv + "&" + locParams() + "&start=" + s + "&end=" + addDays(s, 37);
      return getJson(url).then(function (c) { return c.items || []; }, function () { return null; }).then(function (cal) {
        return { generatedAt: new Date().toISOString(), location: loc, days: days, calendar: cal || [], calendarError: !cal };
      });
    });
  }

  /* Annonces automatiques du calendrier juif (Hebcal) : ce qui arrive dans les prochains jours.
   * Jeûnes : 10 jours avant, avec l'heure de début et de fin (celles de la feuille des horaires si elle les donne).
   * Fêtes : 3 semaines avant. Fêtes mineures et Chabbatot spéciaux : 10 jours. Roch Hodech : 7 jours. */
  var FAST_FR = [[/assarah|10\s*t[ée]vet/i, "Jeûne du 10 Tévet"], [/esther/i, "Jeûne d'Esther"], [/guedal|gedal/i, "Jeûne de Guedalia"],
    [/tamm?ou?z|17/i, "Jeûne du 17 Tamouz"], [/b[eé]'?\s*av|tich/i, "Jeûne du 9 Av (Ticha Be'Av)"], [/bekhor|bechor|premiers/i, "Jeûne des premiers-nés"]];
  function autoAnnouncements(b, today, tz) {
    if (!b || !b.calendar) return [];
    var out = [], seen = {}, dayN = function (d) { return Math.round((new Date(d + "T12:00:00Z") - new Date(today + "T12:00:00Z")) / 864e5); };
    var fastT = {};
    b.calendar.forEach(function (i) {
      if (i.category !== "zmanim" || i.subcat !== "fast" || i.date.length <= 10) return;
      var d = i.date.slice(0, 10), k = /fin|end/i.test(i.title) ? "end" : "start";
      (fastT[d] = fastT[d] || {})[k] = hm(i.date, tz);
      // jeûne qui commence la veille au soir (9 Av) : on le range au jour du jeûne
      if (k === "start" && /T(1[5-9]|2)/.test(i.date)) { var n = addDays(d, 1); (fastT[n] = fastT[n] || {}).start = hm(i.date, tz) + " (la veille)"; }
    });
    b.calendar.forEach(function (i) {
      var d = i.date.slice(0, 10), n = dayN(d), t = clean(i.title), sub = i.subcat || "";
      if (n < 1 || (i.category !== "holiday" && i.category !== "roshchodesh") || sub === "modern" || /bougie|hanouk|chouchan|shushan/i.test(t)) return;
      var lim = i.category === "roshchodesh" ? 7 : sub === "fast" ? 10 : sub === "major" ? 21 : 10;
      if (n > lim) return;
      var name = t, detail = "";
      if (sub === "fast") {
        FAST_FR.some(function (f) { if (f[0].test(t)) { name = f[1]; return true; } return false; });
        var sd = schedule && schedule.byDate && schedule.byDate[d], st = sd ? [sd.title, sd.event].join(" ") : "";
        var m = st.match(/d[ée]but[^0-9]*(\d{1,2})\s*h\s*(\d{2})[\s\S]*?fin[^0-9]*(\d{1,2})\s*h\s*(\d{2})/i);
        var ft = m ? { start: pad(+m[1]) + ":" + m[2], end: pad(+m[3]) + ":" + m[4] } : fastT[d];
        if (ft && (ft.start || ft.end)) detail = (ft.start ? "Début " + ft.start : "") + (ft.start && ft.end ? " · " : "") + (ft.end ? "fin " + ft.end : "");
      }
      var key = name.replace(/\s+[IVX]+(\s*\(.*\))?$/, "").replace(/^Roch H\S*odech/i, "Roch Hodech");
      if (seen[key]) return; seen[key] = 1;
      if (/^Erev/i.test(name) && out.some(function (o) { return o.d === d; })) return; // veille déjà annoncée (ex. jeûne d'Esther)
      if (/^Roch H/i.test(name)) name = key;
      var when = n === 1 ? "Demain" : new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(d + "T12:00:00Z"));
      out.push({ d: d, when: when.charAt(0).toUpperCase() + when.slice(1), name: name, detail: detail, fast: sub === "fast" });
    });
    return out.sort(function (a, c) { return a.d.localeCompare(c.d); });
  }

  var state = { bundle: read(cacheKey), offline: false };
  function refresh() {
    return buildBundle().then(function (b) { state.bundle = b; state.offline = false; write(cacheKey, b); render(true); })
      .catch(function () { state.offline = true; render(true); });
  }

  /* ───────── Rendu (scène 1920×1080 mise à l'échelle) ───────── */
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var clean = function (x) { return x.normalize("NFC").replace(/[\u0331\u0332\u0323]/g, ""); };
  var toMin = function (t) { var p = t.split(":").map(Number); return p[0] * 60 + p[1]; };
  var pad = function (n) { return String(n).padStart(2, "0"); };
  var parashaName = function (p) { return clean(p.title).replace(/^Parach?a?h?\s*/i, ""); };
  var validTime = function (t) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(t); };

  function buildPrayers() {
    return (CFG.prayers || []).map(function (p) {
      return { id: p.id, group: p.group, label: p.label, labelHe: p.labelHe,
               times: String(p.times || "").split(/[\/,;]/).map(function (x) { return x.trim(); }).filter(validTime) };
    });
  }
  var prayers = buildPrayers();
  /* Calendrier des offices (assets/synagogue-horaires.json) : prioritaire sur les horaires de la semaine type */
  var K_SCHED = "sd.schedule.v1";
  var schedule = read(K_SCHED);
  // Fichier des horaires du site + feuille déposée en PDF depuis l'administration (base Google, prioritaire)
  // feuille déposée depuis l'administration, enregistrée sur l'hébergement (marche pour tous les écrans)
  var SCHED_API = BASE_CFG.scheduleApi || "https://bethchalom.corpushovdjo.com/horaires-api.php";
  function loadSchedule() {
    if (!CFG.scheduleUrl) return;
    var getJ = function (u) { return fetch(u, { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
    var src = function (u) { return getJ(u).then(function (j) { return j && j.ok && j.schedule ? { s: j.schedule, at: j.updated || j.scheduleUpdated || "" } : null; }, function () { return null; }); };
    var remoteSched = BASE_CFG.remoteUrl ? src(BASE_CFG.remoteUrl + (BASE_CFG.remoteUrl.indexOf("?") < 0 ? "?" : "&") + "what=schedule&t=" + Date.now()) : Promise.resolve(null);
    var apiSched = SCHED_API ? src(SCHED_API + "?t=" + Date.now()) : Promise.resolve(null);
    Promise.all([getJ(CFG.scheduleUrl).catch(function () { return undefined; }), remoteSched, apiSched]).then(function (r) {
      var extra = [r[1], r[2]].filter(function (x) { return x && x.s && x.s.days && x.s.days.length; })
        .sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
      // un fichier illisible (hors connexion, page de vérification…) : on garde la copie locale plutôt que de tout perdre
      if (r[0] === undefined && !extra.length) { setTimeout(loadSchedule, 60000); return; }
      var by = {};
      (r[0] ? r[0].days || [] : []).forEach(function (d) { by[d.date] = d; });
      extra.forEach(function (x) { x.s.days.forEach(function (d) { by[d.date] = d; }); }); // la feuille la plus récente gagne
      schedule = { url: CFG.scheduleUrl, byDate: by }; write(K_SCHED, schedule); render(true);
    });
  }
  if (schedule && schedule.url !== CFG.scheduleUrl) schedule = null;
  var SROWS = [["chaharit", "Chaharit", "שחרית"], ["minha", "Minha", "מנחה"], ["arvit", "Arvit", "ערבית"], ["sortie", "", ""]];
  var HE_DAY = ["יום ראשון", "יום שני", "יום שלישי", "יום רביעי", "יום חמישי", "ערב שבת", "שבת קודש"];

  /* Colonne des offices : le calendrier s'il couvre aujourd'hui, sinon la semaine type */
  function officeView(tz, today, group) {
    var sd = schedule && schedule.byDate;
    if (sd && sd[today]) {
      var groups = [];
      [0, 1].forEach(function (i) {
        var d = sd[addDays(today, i)]; if (!d) return;
        var dt = new Date(d.date + "T12:00:00Z");
        var wdn = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(dt);
        var rows = [], zt = state.bundle && state.bundle.days ? state.bundle.days[d.date] : null;
        SROWS.forEach(function (k) {
          var c = d[k[0]]; if (!c) return;
          rows.push({ id: d.date + k[0], label: k[0] === "sortie" ? (d.sortieLabel || "Sortie") : k[1], labelHe: k[2],
                      times: (c.times || []).filter(validTime), text: c.text || "", note: c.note || "", win: i === 0 ? officeWindow(k[0], zt, tz) : "", counts: k[0] !== "sortie" });
        });
        groups.push({ title: (i === 0 ? "Aujourd'hui · " : i === 1 ? "Demain · " : "") + wdn, he: HE_DAY[dt.getUTCDay()],
                      sub: i === 0 ? "" : [d.event, d.title].filter(Boolean).join(" · "), isToday: i === 0, rows: rows });
      });
      return groups;
    }
    return GROUPS.map(function (g) {
      return { title: g.title + (g.key === group ? " · aujourd'hui" : ""), he: g.he, sub: "", isToday: g.key === group,
               rows: prayers.filter(function (p) { return p.group === g.key; }).map(function (p) { return { id: p.id, label: p.label, labelHe: p.labelHe, times: p.times, counts: true,
        win: g.key === group ? officeWindow(windowKey(p.label), state.bundle && state.bundle.days ? state.bundle.days[today] : null, tz) : "" }; }) };
    }).filter(function (g) { return g.rows.length; });
  }

  var GROUPS = [{ key: "weekday", title: "Semaine", he: "חול" }, { key: "friday", title: "Vendredi", he: "ערב שבת" }, { key: "shabbat", title: "Chabbat", he: "שבת" }];

  var stage = document.createElement("div");
  stage.className = "sd-stage";
  // Fond de l'écran (réglage « background » ; ?fond=… dans l'adresse pour un aperçu)
  var BGS = { photo: 0, ciel: 1, ivoire: 1, pierre: 1, "bleu-doux": 0, nuit: 0, ohel: 2, "marbre-nuit": 1, "luxe-or": 2, "luxe-marine": 2, "luxe-bordeaux": 2 };
  function applyBg() {
    var q = (window.location.search.match(/[?&]fond=([\w-]+)/) || [])[1];
    var bg = q in BGS ? q : CFG.background in BGS ? CFG.background : "ohel";
    stage.setAttribute("data-bg", bg);
    stage.classList.toggle("bg-light", BGS[bg] === 1);
    stage.classList.toggle("bg-clair", BGS[bg] === 2);
  }
  applyBg();
  root.appendChild(stage);
  /* Mise à l'échelle : certains navigateurs de télévision annoncent une taille de fenêtre fausse,
     on prend donc la plus petite taille visible connue. Réglage manuel à la télécommande :
     touches + / − (ou haut / bas) pour agrandir / réduire, 0 pour revenir au réglage auto. */
  var K_ZOOM = "sd.zoom.v1";
  var userZoom = Number(read(K_ZOOM)) || 1;
  function viewSize() {
    var w = [window.innerWidth, document.documentElement.clientWidth], h = [window.innerHeight, document.documentElement.clientHeight];
    if (window.visualViewport) { w.push(window.visualViewport.width); h.push(window.visualViewport.height); }
    var pick = function (a) { return Math.min.apply(null, a.filter(function (x) { return x > 0; })); };
    return { w: pick(w), h: pick(h) };
  }
  function fit() {
    var v = viewSize(), s = Math.min(v.w / 1920, v.h / 1080) * userZoom;
    stage.style.left = Math.round((v.w - 1920 * s) / 2) + "px";
    stage.style.top = Math.round((v.h - 1080 * s) / 2) + "px";
    stage.style.transform = "scale(" + s + ")";
  }
  var zoomTip = null;
  function setZoom(z) {
    userZoom = Math.max(0.5, Math.min(1.5, Math.round(z * 100) / 100)); write(K_ZOOM, userZoom); fit();
    if (!zoomTip) { zoomTip = document.createElement("div"); zoomTip.className = "sd-zoomtip"; document.body.appendChild(zoomTip); }
    zoomTip.textContent = "Taille : " + Math.round(userZoom * 100) + " %"; zoomTip.style.opacity = "1";
    clearTimeout(setZoom.t); setZoom.t = setTimeout(function () { zoomTip.style.opacity = "0"; }, 2000);
  }
  window.addEventListener("keydown", function (e) {
    var k = e.key;
    if (k === "+" || k === "=" || k === "ArrowUp" || k === "ChannelUp") { setZoom(userZoom + 0.02); e.preventDefault(); }
    else if (k === "-" || k === "ArrowDown" || k === "ChannelDown") { setZoom(userZoom - 0.02); e.preventDefault(); }
    else if (k === "0") setZoom(1);
  });
  window.addEventListener("resize", fit);
  if (window.visualViewport) window.visualViewport.addEventListener("resize", fit);
  fit();
  // les navigateurs de télévision donnent souvent la bonne taille quelques secondes après l'ouverture
  [500, 1500, 3000, 6000, 12000].forEach(function (t) { setTimeout(fit, t); });

  var lastMinute = "";
  function render(force) {
    var now = new Date();
    var b = state.bundle;
    var tz = (b && b.location && b.location.tzid) || Intl.DateTimeFormat().resolvedOptions().timeZone;
    var np = nowParts(tz, now);
    var nowMin = np.h * 60 + np.m;
    var wd = weekdayIn(tz, now);
    var group = wd === 6 ? "shabbat" : wd === 5 ? "friday" : "weekday";
    var view = officeView(tz, todayIn(tz, now), group);
    var all = [];
    view.filter(function (g) { return g.isToday; }).forEach(function (g) { g.rows.forEach(function (p) { if (p.counts) p.times.forEach(function (t) { all.push({ id: p.id, t: t, min: toMin(t) }); }); }); });
    all.sort(function (a, c) { return a.min - c.min; });
    var next = all.find(function (x) { return x.min * 60 > nowMin * 60 + np.s - 1; }) || null;
    var remain = next ? next.min * 60 - (nowMin * 60 + np.s) : 0;

    // tic de chaque seconde : uniquement l'horloge et le compte à rebours
    var key = todayIn(tz, now) + nowMin + (next ? next.id + next.t : "");
    if (!force && key === lastMinute) {
      updateDedx();
      var clk = stage.querySelector("[data-clock]"); if (clk) clk.innerHTML = clockHtml(np);
      var cd = stage.querySelector("[data-countdown]");
      if (cd) cd.textContent = pad(Math.floor(remain / 3600)) + ":" + pad(Math.floor((remain % 3600) / 60)) + ":" + pad(remain % 60);
      return;
    }
    lastMinute = key;

    var today = todayIn(tz, now);
    var times = b && b.days ? b.days[today] : null;
    var hd = hebrewDate(tz, now, times);
    var up = b ? upcoming(b.calendar, tz, now) : null;
    var loc = b ? b.location : null;
    var h = "";
    // Événement du jour (feuille des horaires, sinon calendrier Hebcal) : affiché en tête des annonces
    var sd0 = schedule && schedule.byDate && schedule.byDate[today];
    var evs = sd0 ? [sd0.title, sd0.event].filter(Boolean) : [];
    if (!evs.length && b) b.calendar.forEach(function (i) {
      if (i.date.slice(0, 10) === today && (i.category === "holiday" || i.category === "roshchodesh")) evs.push(clean(i.title));
    });
    var evText = evs.join(" · ");
    var shortDate = function (iso) { return new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(iso.slice(0, 10) + "T12:00:00Z")); };
    var longDate = function (iso) { return new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(iso.slice(0, 10) + "T12:00:00Z")); };
    // Hanouka : prochaine bougie (Hebcal), annoncée 3 semaines avant le 1er allumage puis chaque soir
    var han = null;
    if (b) b.calendar.forEach(function (i) {
      var m = clean(i.title).match(/^Hanouk?ah?\s*:\s*(\d)\s*Bougie/i);
      if (m && !han && i.date.slice(0, 10) >= today) han = { n: +m[1], date: i.date.slice(0, 10) };
    });
    var hanLabel = function (h) { return (h.n === 1 ? "1re" : h.n + "e") + " bougie de Hanouka"; };
    var hanAnn = "";
    if (han && han.date === today) hanAnn = "Ce soir : allumage de la " + hanLabel(han);
    else if (han && han.n === 1 && han.date <= addDays(today, 21)) hanAnn = "Hanouka : 1er allumage " + longDate(han.date);
    // Mode Hanouka : du 1er soir au 8e jour (d'après Hebcal) ; ?hanouka=3 dans l'adresse pour un aperçu
    var qh = (window.location.search.match(/[?&]hanouka=(\d)/) || [])[1];
    var hanTonight = null, hanDay8 = false;
    if (qh) hanTonight = { n: +qh, time: "" };
    else if (b) b.calendar.forEach(function (i) {
      if (i.date.slice(0, 10) !== today) return;
      var t = clean(i.title), m = t.match(/^Hanouk?ah?\s*:\s*(\d)\s*Bougie/i);
      if (m) hanTonight = { n: +m[1], time: i.date.length > 10 ? hm(i.date, tz) : "" };
      else if (/^Hanouk?ah?\s*:\s*8/i.test(t)) hanDay8 = true;
    });
    // heure d'allumage de la feuille des horaires (« ce soir on allume à partir de 17h39 ») si elle est donnée
    if (hanTonight && sd0) { var mh = [sd0.title, sd0.event].join(" ").match(/allume[^0-9]*?(\d{1,2})\s*h\s*(\d{2})/i); if (mh) hanTonight.time = pad(+mh[1]) + ":" + mh[2]; }
    var hanMode = CFG.hanoukaMode !== "off" && (hanTonight || hanDay8);
    // texte de l'heure d'allumage : vendredi = avant Chabbat (à partir du Plag), samedi = après la sortie de Chabbat
    var hanWhen = "";
    if (hanTonight && hanTonight.time) {
      var dow = weekdayIn(tz, now), plagT = hm(resolveZman(times, "plag", zMethod("plag")), tz);
      if (dow === 5) hanWhen = "Allumage entre <b>" + esc(plagT) + "</b> et <b>" + esc(hanTonight.time) + "</b> (avant Chabbat)";
      else if (dow === 6) hanWhen = "Allumage après la sortie de Chabbat (<b>" + esc(hanTonight.time) + "</b>)";
      else hanWhen = "Allumage à partir de <b>" + esc(hanTonight.time) + "</b>";
    }
    stage.classList.toggle("is-hanouka", !!hanMode);

    // En-tête
    h += '<header class="sd-header"><div class="sd-brand">' +
      '<a class="sd-logo glass" href="' + esc(CFG.adminUrl) + '" aria-label="Modifier l\'écran"><span class="serif sd-star-ic">✡\uFE0E</span></a><div>' +
      '<div class="serif gold-text sd-name">' + esc(CFG.name) + "</div>" +
      '<div class="sd-sub"><span class="hebrew">' + esc(CFG.nameHe) + "</span>" +
      (loc ? '<span class="sd-city">' + esc(CFG.cityLabel || loc.city) + " · " + esc(loc.country) + "</span>" : "") + "</div></div></div>" +
      '<div class="sd-dates"><div class="serif sd-greg">' + esc(frenchDate(tz, now)) + "</div>" +
      '<div class="sd-hdate"><span class="gold">' + esc(hd.fr) + '</span><span class="hebrew">' + esc(hd.he) + "</span></div></div>" +
      '<div class="sd-right"><div class="num gold-text sd-clock" data-clock>' + clockHtml(np) + "</div>" +
      (up && up.parasha ? '<div class="sd-par"><span>Paracha</span><span class="serif">' + esc(parashaName(up.parasha)) + '</span><span class="hebrew">' + esc(up.parasha.hebrew) + "</span></div>" : "") +
      "</div></header><div class=\"hair sd-hair\"></div>";

    // Offices
    h += '<section class="glass sd-col sd-prayers"><div class="sd-phead"><h2 class="serif gold-text">Offices <span class="hebrew">תפילות</span></h2>';
    if (CFG.showCountdown && next) {
      h += '<div class="next-glow sd-next"><div class="sd-nlabel">Prochain office<br><b>' + next.t + '</b></div><div class="num gold-text sd-cd" data-countdown>' +
        pad(Math.floor(remain / 3600)) + ":" + pad(Math.floor((remain % 3600) / 60)) + ":" + pad(remain % 60) + "</div></div>";
    }
    h += '</div><div class="hair"></div><div class="sd-groups">';
    view.forEach(function (g) {
      h += '<div><div class="sd-gtitle"><span>' + esc(g.title) + '</span><span class="hebrew">' + esc(g.he) + "</span></div>" +
        (g.sub ? '<div class="sd-gsub">' + esc(g.sub) + "</div>" : "");
      g.rows.forEach(function (p) {
        var isNext = g.isToday && next && next.id === p.id;
        var info = [p.note, p.win].filter(Boolean).join(" · ");
        h += '<div class="sd-row ' + (isNext ? "next-glow" : "") + '"><div class="sd-rl"><div class="sd-plabel"><span class="serif">' + esc(p.label) + "</span>" +
          (p.labelHe ? '<span class="hebrew sd-phe">' + esc(p.labelHe) + "</span>" : "") + "</div>" +
          (info ? '<div class="sd-pnote">' + esc(info) + "</div>" : "") + "</div>" +
          '<div class="num sd-ptimes">' + p.times.map(function (t) { return '<span class="' + (isNext && next.t === t ? "gold-text" : "") + '">' + t + "</span>"; }).join("") +
          (p.text ? '<span class="sd-ptext">' + esc(p.text) + "</span>" : "") + "</div></div>";
      });
      h += "</div>";
    });
    h += "</div></section>";

    // Zmanim
    h += '<section class="glass sd-col sd-zmanim"><h2 class="serif gold-text">Zmanim <span class="hebrew">זמני היום</span></h2><div class="hair"></div>';
    if (!times) h += '<div class="sd-wait">Horaires indisponibles : en attente de Hebcal…</div>';
    h += "<ul>";
    CFG.zmanim.forEach(function (z) {
      var def = CATALOG[z.id]; if (!def) return;
      h += '<li><span class="sd-zl"><span class="sd-zfr">' + esc(def.short || def.fr) + '</span><span class="hebrew sd-zhe">' + def.he + "</span></span>" +
        '<span class="num gold-text sd-zt">' + hm(resolveZman(times, z.id, z.method), tz) + "</span></li>";
    });
    h += "</ul></section>";

    // Chabbat
    h += '<section class="glass sd-col sd-shabbat"><h2 class="serif gold-text">Chabbat <span class="hebrew">שבת</span></h2><div class="hair"></div>';
    if (up && up.parasha) h += '<div class="sd-pbig"><div class="serif">' + esc(parashaName(up.parasha)) + '</div><div class="hebrew gold">' + esc(up.parasha.hebrew) + "</div></div>";
    h += '<div class="sd-tiles">' + tile("Entrée", "הדלקת נרות", up && up.candles, tz) + tile("Sortie", "הבדלה", up && up.havdalah, tz) + "</div>";
    // prochains événements avec leur date (Hanouka, Roch Hodech, fêtes)
    var nextEv = [];
    if (han) nextEv.push({ t: hanLabel(han), d: han.date });
    if (up && up.roshChodesh) nextEv.push({ t: clean(up.roshChodesh.title), d: up.roshChodesh.date.slice(0, 10) });
    if (up) (up.holidays || []).forEach(function (i) { if (!/bougie/i.test(i.title)) nextEv.push({ t: clean(i.title), d: i.date.slice(0, 10) }); });
    nextEv.sort(function (a, c) { return a.d.localeCompare(c.d); });
    h += '<div class="sd-cal">' + nextEv.filter(function (e, k) { return nextEv.findIndex(function (x) { return x.t === e.t; }) === k; }).slice(0, 2).map(function (e) {
      return '<div class="sd-evl"><span class="gold">' + esc(e.t) + "</span><span>" + esc(e.d === today ? "ce soir" : shortDate(e.d)) + "</span></div>";
    }).join("") + "</div></section>";

    // Annonces automatiques : jeûnes (avec début et fin), fêtes, Roch Hodech, Chabbatot spéciaux à venir
    var autoAnn = autoAnnouncements(b, today, tz);
    // Annonces (pendant Hanouka : la hanoukia allumée du soir, puis les annonces)
    if (hanMode) {
      var hn = hanTonight ? hanTonight.n : 8;
      h += '<section class="glass sd-col sd-ann sd-han"><h2 class="serif gold-text">Hanouka <span class="hebrew">חנוכה</span></h2><div class="hair"></div>' +
        '<div class="sd-han-m">' + menorah(hn) + "</div>" +
        '<div class="sd-han-t">' + (hanTonight ? "Ce soir : <b>" + esc((hanTonight.n === 1 ? "1re" : hanTonight.n + "e") + " bougie") + "</b>" : "<b>8e jour de Hanouka</b> · חג אורים שמח") + "</div>" +
        (hanTonight ? '<div class="sd-han-s">' + (hanWhen || '<span class="hebrew">חג אורים שמח</span>') + "</div>" : "") +
        (CFG.announcements.length ? "<ul>" + CFG.announcements.slice(0, 3).map(function (a) { return "<li>" + esc(a) + "</li>"; }).join("") + "</ul>" : "") + "</section>";
    } else
    h += '<section class="glass sd-col sd-ann"><h2 class="serif gold-text">Annonces <span class="hebrew">הודעות</span></h2><div class="hair"></div>' +
      (evText || hanAnn || autoAnn.length || CFG.announcements.length ? "<ul>" + (hanAnn ? '<li class="sd-ann-ev">' + esc(hanAnn) + "</li>" : "") + (evText ? '<li class="sd-ann-ev">' + esc(evText) + "</li>" : "") +
        autoAnn.slice(0, Math.max(1, 4 - CFG.announcements.length - (evText ? 1 : 0) - (hanAnn ? 1 : 0))).map(function (a) {
          return '<li class="sd-ann-auto"><b>' + esc(a.when) + "</b> : " + esc(a.name) + (a.detail ? '<span class="sd-ann-d">' + esc(a.detail) + "</span>" : "") + "</li>"; }).join("") +
        CFG.announcements.slice(0, 5).map(function (a) { return "<li>" + esc(a) + "</li>"; }).join("") + "</ul>"
                                : '<div class="sd-empty">Aucune annonce pour le moment</div>') + "</section>";

    // Case à dédier (parrainage payant), texte modifiable dans l'administration
    var sp = String(CFG.sponsor || "").trim();
    h += '<section class="glass sd-col sd-sponsor' + (sp ? " is-on" : "") + '"><div class="sd-sp-head"><span class="serif gold-text">' + (sp ? "Dédicace" : "Espace à dédier") +
      '</span><span class="hebrew gold">הקדשה</span></div>' +
      (sp ? '<div class="sd-sp-text">' + esc(sp) + "</div>"
          : '<div class="sd-sp-text sd-sp-empty">Anniversaire, Azkara, Bar Mitsva, mariage… Dédiez cet écran à un proche.' +
            '<b class="sd-sp-contact">' + esc(CFG.sponsorContact || "Contactez M. Zarka, responsable de la synagogue") + "</b></div>") + "</section>";

    // Pied
    // Dédicaces ajoutées depuis l'administration : elles tournent au-dessus de la dédicace principale (fixe)
    var dedx = dedExtras();
    stage.classList.toggle("has-dedx", dedx.length > 0);
    if (dedx.length) {
      var dstyle = dedStyle();
      if (dstyle === "defilant") {
        var items = dedRing().map(function (d) { return '<span dir="auto">' + esc(d) + "</span><i>✦</i>"; }).join("");
        var dur = Math.max(20, dedRing().join(" ").length * 0.28);
        h += '<div class="sd-dedx sd-dedx-defil"><div class="sd-dedx-track gold-text" style="animation-duration:' + dur.toFixed(1) + "s;animation-delay:-" + ((Date.now() / 1000) % dur).toFixed(1) + 's">' + items + items + "</div></div>";
      } else if (dstyle === "carrousel") h += '<div class="sd-car" data-car></div>';
      else h += '<div class="sd-dedx sd-dedx-' + dstyle + '" data-dedx></div>';
      lastDedx = ""; carStep = null;
    }
    // Dédicace principale : toujours affichée, fixe, dans son cadre doré ; les dédicaces ajoutées défilent au-dessus
    if (mainDedHtml() && !(dedx.length && dedStyle() === "carrousel")) h += '<div class="sd-ded">' + mainDedHtml() + "</div>";
    h += '<footer class="sd-foot"><span>' + esc(CFG.footerLeft) + (state.offline ? " · hors connexion" : "") + "</span><span>" +
      esc(CFG.footerRight) + "</span></footer>";

    stage.innerHTML = h;
    updateDedx();
    // beaucoup d'offices : la liste rétrécit jusqu'à tenir dans le cadre
    var groups = stage.querySelector(".sd-groups");
    for (var fs = 11; fs > 6 && groups.scrollHeight > groups.clientHeight + 1; fs -= 0.25) groups.style.fontSize = (fs - 0.25) + "px";
    // noms de zmanim trop longs : ils rétrécissent un peu au lieu de toucher les heures
    var zul = stage.querySelector(".sd-zmanim ul"), zls = stage.querySelectorAll(".sd-zmanim .sd-zl");
    var zOver = function () { return Array.prototype.some.call(zls, function (e) { return e.scrollWidth > e.clientWidth + 1; }); };
    if (zul) for (var zs = 23; zs > 15 && zOver(); zs -= 0.5) zul.style.fontSize = (zs - 0.5) + "px";
    var spT = stage.querySelector(".sd-sp-text"), spB = stage.querySelector(".sd-sponsor");
    if (spT) for (var ss = 22; ss > 13 && spB.scrollHeight > spB.clientHeight + 1; ss -= 1) spT.style.fontSize = (ss - 1) + "px";
    // beaucoup d'annonces : le texte rétrécit jusqu'à tenir dans le cadre
    var ann = stage.querySelector(".sd-ann"), annList = ann && ann.querySelector("ul");
    if (annList) for (var as = 25; as > 12 && ann.scrollHeight > ann.clientHeight + 1; as -= 1) annList.style.fontSize = (as - 1) + "px";
  }
  /* Hanoukia : 8 bougies + chamach au centre ; les bougies du soir s'allument de droite à gauche */
  function menorah(n) {
    var order = [8, 7, 6, 5, 3, 2, 1, 0], lit = {}, s = "";
    order.slice(0, Math.max(0, Math.min(8, n))).forEach(function (i) { lit[i] = 1; });
    lit[4] = n > 0;
    for (var i = 0; i < 9; i++) {
      var x = 24 + i * 39, top = i === 4 ? 26 : 44, on = !!lit[i];
      s += '<rect x="' + (x - 6) + '" y="' + top + '" width="12" height="' + (78 - top) + '" rx="2" fill="' + (on ? "url(#hc)" : "#d9d4c7") + '"/>' +
        '<rect x="' + (x - 10) + '" y="78" width="20" height="6" rx="2" fill="url(#hg)"/>';
      if (on) s += '<g class="sd-fl" style="transform-origin:' + x + 'px ' + (top - 2) + 'px;animation-delay:-' + (i * 0.37).toFixed(2) + 's">' +
        '<circle cx="' + x + '" cy="' + (top - 12) + '" r="13" fill="url(#hglow)"/>' +
        '<path d="M' + x + ' ' + (top - 26) + ' C' + (x + 7) + ' ' + (top - 15) + ' ' + (x + 6) + ' ' + (top - 4) + ' ' + x + ' ' + (top - 2) +
        ' C' + (x - 6) + ' ' + (top - 4) + ' ' + (x - 7) + ' ' + (top - 15) + ' ' + x + ' ' + (top - 26) + 'Z" fill="url(#hf)"/></g>';
    }
    return '<svg viewBox="0 0 360 118" role="img" aria-label="Hanoukia, ' + n + ' bougie(s) allumée(s)">' +
      '<defs><linearGradient id="hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3d98a"/><stop offset="1" stop-color="#a77b22"/></linearGradient>' +
      '<linearGradient id="hc" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e8e2d2"/></linearGradient>' +
      '<radialGradient id="hf" cx=".5" cy=".7" r=".6"><stop offset="0" stop-color="#fff6c8"/><stop offset=".55" stop-color="#ffb52e"/><stop offset="1" stop-color="#f06a10"/></radialGradient>' +
      '<radialGradient id="hglow"><stop offset="0" stop-color="rgba(255,190,70,.55)"/><stop offset="1" stop-color="rgba(255,190,70,0)"/></radialGradient></defs>' +
      '<rect x="14" y="84" width="332" height="7" rx="3" fill="url(#hg)"/><rect x="174" y="91" width="12" height="16" fill="url(#hg)"/>' +
      '<path d="M140 116 Q180 100 220 116Z" fill="url(#hg)"/>' + s + "</svg>";
  }
  /* Dédicaces tournantes (bas de l'écran) : « fondu » une à la fois, « trois » par groupe de trois, « defilant » en bandeau */
  function dedExtras() {
    var x = CFG.dedicationsExtra;
    if (typeof x === "string") x = x.split("\n");
    // chaque dédicace : un texte, ou { text, until: "AAAA-MM-JJ" } (elle disparaît toute seule après cette date)
    var today = todayIn("Europe/Paris");
    return (Array.isArray(x) ? x : []).map(function (d) {
      // { text, from, until } : affichée seulement du « from » au « until » inclus (dates facultatives)
      if (d && typeof d === "object") return (d.until && String(d.until) < today) || (d.from && String(d.from) > today) ? "" : String(d.text || "").trim();
      return String(d).trim();
    }).filter(Boolean).slice(0, 40);
  }
  function dedStyle() {
    var q = (window.location.search.match(/[?&]dedx=(carrousel|glisse|fondu|trois|defilant)/) || [])[1];
    return q || (["carrousel", "glisse", "fondu", "trois", "defilant"].indexOf(CFG.dedicationStyle) >= 0 ? CFG.dedicationStyle : "carrousel");
  }
  var lastDedx = "";
  function mainDedText() {
    var names = String(CFG.dedicationNames || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
    return { main: String(CFG.dedication || "").trim(), names: names.join(" ") };
  }
  // grande ligne, puis les noms, séparés par ✦ (présentation d'origine)
  function mainDedHtml() {
    var m = mainDedText(); if (!m.main && !m.names) return "";
    return '<div class="sd-ded-frame">' + (m.main ? '<div class="hebrew gold-text sd-ded-main">' + esc(m.main) + "</div>" : "") +
      (m.main && m.names ? '<div class="sd-ded-sep"><i></i><span>✦</span><i></i></div>' : "") +
      (m.names ? '<div class="hebrew gold-text sd-ded-main">' + esc(m.names) + "</div>" : "") + "</div>";
  }
  // la ronde : la dédicace principale d'abord, puis celles ajoutées
  function dedRing() { return dedExtras(); }
  /* Carrousel : la dédicace du milieu passe à droite, la suivante arrive au milieu depuis la gauche.
     La principale (cadre doré) tourne avec les autres (cases bleues). Positions : +1 gauche, 0 milieu, -1 droite. */
  var carStep = null;
  function carItems() {
    var m = mainDedHtml(), list = (m ? [{ main: true, html: m }] : []);
    return list.concat(dedExtras().map(function (d) { return { html: '<div class="sd-car-txt" dir="auto">' + esc(d) + "</div>" }; }));
  }
  function updateCar() {
    var box = stage.querySelector("[data-car]"); if (!box) return;
    var items = carItems(), n = items.length; if (!n) return;
    // compté depuis l'ouverture de la page : au démarrage, la principale est au milieu, puis la ronde commence
    // la principale reste au milieu « dedicationMainSeconds » (20 s), chaque autre « dedicationSeconds » (5 s)
    var extraSec = Math.max(3, Number(CFG.dedicationSeconds) || 5), mainSec = Math.max(5, Number(CFG.dedicationMainSeconds) || 20);
    var durs = items.map(function (it) { return it.main ? mainSec : extraSec; }), cyc = durs.reduce(function (a, b) { return a + b; }, 0);
    var el0 = (Date.now() - LOADED_AT) / 1000, round = Math.floor(el0 / cyc), off = el0 - round * cyc, ci = 0;
    while (ci < n - 1 && off >= durs[ci]) { off -= durs[ci]; ci++; }
    var step = round * n + ci;
    if (step === carStep) return;
    var fresh = carStep === null || step - carStep > 1; carStep = step;
    var at = function (a) { return ((a % n) + n) % n; };
    var hasMain = !!items[0].main;
    // ce qui doit être visible : clé de carte -> position (+1 gauche, 0 milieu, -1 droite)
    // la principale ne quitte jamais l'écran : au milieu à son tour, sinon garée à droite
    var want = {}, c = at(step);
    if (hasMain) want.P = c === 0 ? 0 : -1;
    if (!(hasMain && c === 0)) want["x" + step] = 0;
    else if (n > 1) want["x" + (step - 1)] = -1;            // la principale au milieu : la précédente reste à droite
    var nx = step + 1; if (hasMain && at(nx) === 0) nx++;   // la suivante à gauche (jamais la principale, déjà à droite)
    var shown = Object.keys(want).map(function (k) { return k === "P" ? 0 : at(Number(k.slice(1))); });
    if (shown.indexOf(at(nx)) < 0) want["x" + nx] = 1;       // jamais deux fois la même dédicace à l'écran
    var make = function (key) {
      var a = key === "P" ? 0 : at(Number(key.slice(1))), it = items[a], el = document.createElement("div");
      el.className = "sd-car-card" + (it.main ? " is-main" : ""); el.setAttribute("data-k", key); el.innerHTML = it.html; return el;
    };
    var place = function (el, pos) { el.setAttribute("data-pos", String(pos)); };
    if (fresh) box.innerHTML = "";
    var have = {};
    Array.prototype.forEach.call(box.children, function (el) { have[el.getAttribute("data-k")] = el; });
    Object.keys(have).forEach(function (k) {                 // ce qui n'est plus voulu sort par la droite
      if (!(k in want)) { place(have[k], -2); setTimeout(function () { if (have[k].parentNode) have[k].parentNode.removeChild(have[k]); }, 1100); }
    });
    Object.keys(want).forEach(function (k) {
      var el = have[k];
      if (!el) { el = make(k); place(el, fresh ? want[k] : 2); box.appendChild(el); void el.offsetWidth; }
      place(el, want[k]);
    });
  }
  function updateDedx() {
    updateCar();
    var box = stage.querySelector("[data-dedx]"); if (!box) return;
    var list = dedRing(); if (!list.length) return;
    var per = dedStyle() === "trois" ? 3 : 1, groups = Math.ceil(list.length / per);
    var sec = Math.max(4, Number(CFG.dedicationSeconds) || 8), g = Math.floor(Date.now() / 1000 / sec) % groups;
    var key = per + ":" + g + ":" + list.length;
    if (key === lastDedx) return;
    var first = !lastDedx; lastDedx = key;
    var html = list.slice(g * per, g * per + per).map(function (d) { return '<div class="sd-dedx-item gold-text" dir="auto">' + esc(d) + "</div>"; }).join("");
    if (first) { box.innerHTML = html; return; }
    if (dedStyle() === "glisse") { // la nouvelle arrive par la gauche et pousse l'ancienne vers la droite
      var old = box.firstElementChild, tmp = document.createElement("div"); tmp.innerHTML = html;
      var nu = tmp.firstElementChild; nu.classList.add("is-enter"); box.appendChild(nu);
      void nu.offsetWidth; nu.classList.remove("is-enter"); if (old) old.classList.add("is-leave");
      setTimeout(function () { if (old && old.parentNode) old.parentNode.removeChild(old); }, 900);
      return;
    }
    box.classList.add("is-out");
    setTimeout(function () { box.innerHTML = html; box.classList.remove("is-out"); }, 450);
  }
  function clockHtml(np) { return pad(np.h) + ":" + pad(np.m) + (CFG.showSeconds ? '<span class="sd-sec">:' + pad(np.s) + "</span>" : ""); }
  function tile(label, he, item, tz) {
    var when = item && item.date;
    // calcul Torah-Box : allumage et sortie de Chabbat recalculés pour ce jour-là (sauf sortie réglée en minutes fixes)
    if (when && torahBox() && (item.category === "candles" || (item.category === "havdalah" && !CFG.havdalah))) {
      var tb = tbDay(when.slice(0, 10)); if (tb) when = tb[item.category] || when;
    }
    return '<div class="sd-tile"><div class="sd-tl">' + label + '</div><div class="num gold-text sd-tv">' + hm(when, tz) +
      '</div><div class="sd-ts"><span>' + (item ? esc(wdName(item.date, tz)) : "") + '</span><span class="hebrew">' + he + "</span></div></div>";
  }

  /* ───────── Boucles : seconde, jour, 6 h, retour réseau, réglages publiés ───────── */
  render(true);
  refresh();
  loadSchedule();
  setInterval(loadSchedule, 6 * 3600 * 1000);

  // Base partagée : vérifiée toutes les 30 s ; si quelqu'un a enregistré depuis son téléphone, l'écran se recharge seul.
  // Applique les réglages partagés sans recharger la page (marche aussi quand le navigateur n'a pas de stockage).
  function applyShared(rs) {
    var before = [CFG.geonameid, CFG.candleMinutes, CFG.havdalah, CFG.elevation].join("|");
    remoteSettings = rs;
    CFG = withShared(BASE_CFG, rs);
    // changement de ville ou de bougies : il faut d'autres données Hebcal, on repart de zéro
    if ([CFG.geonameid, CFG.candleMinutes, CFG.havdalah, CFG.elevation].join("|") !== before) { window.location.reload(); return; }
    prayers = buildPrayers();
    applyBg();
    if (!CFG.scheduleUrl) schedule = null;
    else if (!schedule || schedule.url !== CFG.scheduleUrl) loadSchedule();
    render(true);
  }
  var lastScheduleStamp = null, lastSettingsSeen = null;
  function checkRemote() {
    if (!BASE_CFG.remoteUrl) return;
    fetch(BASE_CFG.remoteUrl + (BASE_CFG.remoteUrl.indexOf("?") < 0 ? "?" : "&") + "t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok) return;
        // nouvelle feuille des horaires déposée depuis l'administration
        if (j.scheduleUpdated && j.scheduleUpdated !== lastScheduleStamp) { if (lastScheduleStamp !== null) loadSchedule(); lastScheduleStamp = j.scheduleUpdated; }
        if (JSON.stringify(j.settings || null) !== JSON.stringify(remoteSettings || null)) {
          var first = remoteSettings === undefined || lastSettingsSeen === null;
          try { localStorage.setItem(K_REMOTE, JSON.stringify(j.settings || null)); } catch (e) { /* page sans stockage */ }
          applyShared(j.settings || null);
          // changement fait dans l'administration pendant que l'écran tourne : réinitialisation complète de l'écran
          if (!first) reloadIfOnline();
        }
        lastSettingsSeen = j.updated || "";
      }).catch(function () { /* hors connexion : on garde les derniers réglages */ });
  }
  var lastApiStamp = null;
  function checkSchedApi() {
    if (!SCHED_API || !CFG.scheduleUrl) return;
    fetch(SCHED_API + "?what=stamp&t=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok) return;
      if (j.updated !== lastApiStamp) { if (lastApiStamp !== null) loadSchedule(); lastApiStamp = j.updated; }
    }).catch(function () { /* hors connexion */ });
  }
  checkRemote();
  checkSchedApi();
  setInterval(checkRemote, 15 * 1000);
  setInterval(checkSchedApi, 30 * 1000);
  var lastRenderOk = Date.now();
  setInterval(function () { render(false); lastRenderOk = Date.now(); }, 1000); // si render plante, lastRenderOk n'avance plus
  setInterval(refresh, 6 * 3600 * 1000);
  var day = null;
  setInterval(function () {
    var tz = state.bundle ? state.bundle.location.tzid : "UTC";
    var d = todayIn(tz); if (day && d !== day) refresh(); day = d;
  }, 60000);
  window.addEventListener("online", refresh);

  /* Rafraîchissement automatique de la page entière :
     - dès qu'une nouvelle version du site est en ligne (fichier de version vérifié toutes les 2 min) ;
     - chaque jour aux heures choisies dans l'administration (par défaut 04:00 et 07:00).
     On ne recharge que si le site répond, pour ne jamais laisser une page d'erreur sur la télé. */
  // (paramètre « v » : le seul dont le cache de Shopify tient compte)
  var VERSION_URL = /ecran\.html$/.test(window.location.pathname) ? "ecran-version.json" : "version.json";
  function siteVersion() {
    return fetch(VERSION_URL + "?v=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function reloadIfOnline() { siteVersion().then(function () { window.location.reload(); }, function () { /* hors connexion : on réessaiera */ }); }
  // nouvelle version en ligne : rechargement en moins de 30 s.
  // Garde-fou : si après un rechargement on a toujours l'ancienne version (cache de la télé), on attend 10 min avant de réessayer.
  var K_TRIED = "sd.reloadFor";
  setInterval(function () {
    if (!MY_VERSION || Date.now() - LOADED_AT < 20 * 1000) return;
    siteVersion().then(function (j) {
      if (!j || !j.v || String(j.v) === MY_VERSION) return;
      var tried = ""; try { tried = localStorage.getItem(K_TRIED) || ""; } catch (e) { /* sans stockage */ }
      if (tried === String(j.v) && Date.now() - LOADED_AT < 10 * 60 * 1000) return;
      try { localStorage.setItem(K_TRIED, String(j.v)); } catch (e) { /* sans stockage */ }
      var u = window.location.href.replace(/([?&])sdr=\d+&?/, "$1").replace(/[?&]$/, "");
      window.location.replace(u + (u.indexOf("?") < 0 ? "?" : "&") + "sdr=" + Date.now());
    }, function () {});
  }, 30 * 1000);

  /* Écran sans erreur : en cas de plantage, ou si l'horloge ne tourne plus, la page se recharge toute seule */
  var lastCrashReload = 0;
  try { lastCrashReload = Number(localStorage.getItem("sd.crashAt")) || 0; } catch (e) { /* sans stockage */ }
  function crashReload() {
    if (Date.now() - lastCrashReload < 3 * 60 * 1000) return; // jamais en boucle : au plus une fois toutes les 3 min
    lastCrashReload = Date.now();
    try { localStorage.setItem("sd.crashAt", String(lastCrashReload)); } catch (e) { /* sans stockage */ }
    setTimeout(reloadIfOnline, 5000);
  }
  function healthy() { return Date.now() - lastRenderOk < 15000 && stage.querySelector("[data-clock]") && stage.querySelector(".sd-prayers"); }
  // une erreur ne recharge que si l'écran est vraiment cassé (horloge arrêtée, écran vide ou incomplet)
  window.addEventListener("error", function (e) { if (!e || !e.target || e.target === window) setTimeout(function () { if (!healthy()) crashReload(); }, 20000); });
  setInterval(function () { if (Date.now() - LOADED_AT > 60000 && !healthy()) crashReload(); }, 30 * 1000);
  var lastAuto = "";
  setInterval(function () {
    var tz = state.bundle ? state.bundle.location.tzid : Intl.DateTimeFormat().resolvedOptions().timeZone;
    var np = nowParts(tz, new Date()), hhmm = pad(np.h) + ":" + pad(np.m), stamp = todayIn(tz) + " " + hhmm;
    var times = String(CFG.reloadTimes || "04:00 / 07:00").split(/[\/,;\s]+/).filter(validTime);
    if (times.indexOf(hhmm) >= 0 && stamp !== lastAuto && Date.now() - LOADED_AT > 2 * 60 * 1000) { lastAuto = stamp; reloadIfOnline(); }
    // écran allumé en permanence : rechargement complet toutes les N heures (réglage « reloadEvery », 2 h par défaut)
    var every = Number(CFG.reloadEvery); if (!(every > 0)) every = 2;
    if (Date.now() - LOADED_AT > every * 3600 * 1000 && stamp !== lastAuto) { lastAuto = stamp; reloadIfOnline(); }
  }, 20 * 1000);

  // Les TV se mettent à jour d'elles-mêmes quand l'admin enregistre dans l'éditeur de thème Shopify.
  if (!window.Shopify || !window.Shopify.designMode) {
    setInterval(function () {
      fetch(window.location.pathname + "?sd=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : null; }).then(function (html) {
        if (!html) return;
        var m = html.match(/<script type="application\/json" id="sd-config">([\s\S]*?)<\/script>/);
        if (m && JSON.stringify(JSON.parse(m[1])) !== JSON.stringify(BASE_CFG)) window.location.reload();
      }).catch(function () { /* hors connexion : on garde l'affichage */ });
    }, 60 * 1000);
  }
})();
