/* Lagriba — couche de données partagée par le site public et l'administration.
 *
 * Deux modes :
 *  - « serveur » : api.php répond (hébergement PHP, ex. Hostinger). Les modifications de l'administrateur
 *    sont enregistrées sur le serveur et visibles par tous les visiteurs ; photos et vidéos vont dans uploads/.
 *  - « démo » : pas de PHP (aperçu local, GitHub Pages…). Les modifications sont gardées dans ce navigateur
 *    (IndexedDB), photos et vidéos comprises, pour essayer l'administration sans serveur.
 */
(function (global) {
  "use strict";

  var API = "api.php";
  var DB_NAME = "lagriba", DB_STORE = "kv";
  var mode = null;            // "serveur" | "demo"
  var blobUrls = {};          // cache idb:id -> objectURL

  /* ---------- IndexedDB minimal ---------- */
  function idb() {
    return new Promise(function (ok, ko) {
      if (!global.indexedDB) return ko(new Error("IndexedDB indisponible"));
      var r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(DB_STORE); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { ko(r.error); };
    });
  }
  function idbGet(k) {
    return idb().then(function (db) {
      return new Promise(function (ok, ko) {
        var q = db.transaction(DB_STORE).objectStore(DB_STORE).get(k);
        q.onsuccess = function () { ok(q.result); };
        q.onerror = function () { ko(q.error); };
      });
    }).catch(function () { return undefined; });
  }
  function idbSet(k, v) {
    return idb().then(function (db) {
      return new Promise(function (ok, ko) {
        var t = db.transaction(DB_STORE, "readwrite");
        t.objectStore(DB_STORE).put(v, k);
        t.oncomplete = function () { ok(); };
        t.onerror = function () { ko(t.error); };
      });
    });
  }
  function idbDel(k) {
    return idb().then(function (db) {
      return new Promise(function (ok) {
        var t = db.transaction(DB_STORE, "readwrite");
        t.objectStore(DB_STORE).delete(k);
        t.oncomplete = function () { ok(); };
        t.onerror = function () { ok(); };
      });
    }).catch(function () {});
  }

  /* ---------- Fusion avec les valeurs par défaut ---------- */
  function merge(base, over) {
    if (Array.isArray(base) || Array.isArray(over)) return over !== undefined ? over : base;
    if (base && typeof base === "object") {
      var out = {};
      Object.keys(base).forEach(function (k) { out[k] = base[k]; });
      if (over && typeof over === "object") Object.keys(over).forEach(function (k) { out[k] = merge(base[k], over[k]); });
      return out;
    }
    return over !== undefined ? over : base;
  }

  function fetchJSON(url, opts) {
    return fetch(url, opts).then(function (r) {
      var ct = r.headers.get("content-type") || "";
      if (ct.indexOf("json") < 0) throw new Error("Réponse inattendue (" + r.status + ")");
      return r.json().then(function (j) {
        if (!r.ok || (j && j.ok === false)) { var e = new Error((j && j.erreur) || ("Erreur " + r.status)); e.status = r.status; throw e; }
        return j;
      });
    });
  }

  function post(action, data) {
    return fetchJSON(API + "?action=" + action, {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(data || {})
    });
  }

  var defaults = null;
  function loadDefaults() {
    if (defaults) return Promise.resolve(defaults);
    return fetchJSON("data/site.json?v=" + Date.now(), { cache: "no-store" }).then(function (d) { defaults = d; return d; });
  }

  function detect() {
    if (mode) return Promise.resolve(mode);
    if (location.protocol === "file:") { mode = "demo"; return Promise.resolve(mode); }
    return fetchJSON(API + "?action=ping", { cache: "no-store", credentials: "same-origin" })
      .then(function (j) { mode = j && j.lagriba ? "serveur" : "demo"; return mode; })
      .catch(function () { mode = "demo"; return mode; });
  }

  /* ---------- API publique ---------- */
  var Store = {
    mode: function () { return mode; },

    load: function () {
      return Promise.all([loadDefaults(), detect()]).then(function (r) {
        var def = r[0];
        if (mode === "serveur") {
          return fetchJSON(API + "?action=get&t=" + Date.now(), { cache: "no-store", credentials: "same-origin" })
            .then(function (j) { return merge(def, j.site || {}); })
            .catch(function () { return def; });
        }
        return idbGet("site").then(function (s) { return merge(def, s || {}); });
      });
    },

    save: function (site) {
      if (mode === "serveur") {
        return fetchJSON(API + "?action=save", {
          method: "POST", credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ site: site })
        });
      }
      return idbSet("site", site);
    },

    reset: function () {
      if (mode === "serveur") return fetchJSON(API + "?action=reset", { method: "POST", credentials: "same-origin" });
      return idbDel("site");
    },

    /* Envoie un fichier (photo, vidéo, logo…) et renvoie l'adresse à mettre dans les données. */
    upload: function (file, onProgress) {
      if (mode === "serveur") {
        return new Promise(function (ok, ko) {
          var fd = new FormData(); fd.append("fichier", file);
          var x = new XMLHttpRequest();
          x.open("POST", API + "?action=upload");
          x.withCredentials = true;
          x.upload.onprogress = function (e) { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
          x.onload = function () {
            var j; try { j = JSON.parse(x.responseText); } catch (e) { return ko(new Error("Réponse du serveur illisible")); }
            if (x.status >= 200 && x.status < 300 && j.ok) ok(j.url); else ko(new Error(j.erreur || ("Erreur " + x.status)));
          };
          x.onerror = function () { ko(new Error("Connexion interrompue")); };
          x.send(fd);
        });
      }
      var id = "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      if (onProgress) onProgress(1);
      return idbSet("media:" + id, file).then(function () { return "idb:" + id; });
    },

    removeMedia: function (url) {
      if (!url) return Promise.resolve();
      if (url.indexOf("idb:") === 0) {
        if (blobUrls[url]) { URL.revokeObjectURL(blobUrls[url]); delete blobUrls[url]; }
        return idbDel("media:" + url.slice(4));
      }
      if (mode === "serveur" && url.indexOf("uploads/") === 0) {
        return fetchJSON(API + "?action=delete", {
          method: "POST", credentials: "same-origin",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: url })
        }).catch(function () {});
      }
      return Promise.resolve();
    },

    /* Transforme une adresse enregistrée en adresse affichable (les médias de démo sont dans IndexedDB). */
    resolve: function (url) {
      if (!url || url.indexOf("idb:") !== 0) return Promise.resolve(url || "");
      if (blobUrls[url]) return Promise.resolve(blobUrls[url]);
      return idbGet("media:" + url.slice(4)).then(function (b) {
        if (!b) return "";
        blobUrls[url] = URL.createObjectURL(b);
        return blobUrls[url];
      });
    },

    /* Demandes de bénédiction : sur le serveur, ou dans ce navigateur en mode démo. */
    bless: {
      send: function (d) {
        if (mode === "serveur") return post("bless", d);
        return idbGet("demandes").then(function (l) {
          l = l || [];
          var x = {}; Object.keys(d).forEach(function (k) { x[k] = d[k]; });
          x.id = Date.now().toString(36); x.date = new Date().toISOString(); x.traite = false;
          l.unshift(x); return idbSet("demandes", l);
        });
      },
      list: function () {
        if (mode === "serveur") return fetchJSON(API + "?action=demandes&t=" + Date.now(), { cache: "no-store", credentials: "same-origin" }).then(function (j) { return j.demandes; });
        return idbGet("demandes").then(function (l) { return l || []; });
      },
      update: function (id, traite) {
        if (mode === "serveur") return post("demande-maj", { id: id, traite: traite });
        return idbGet("demandes").then(function (l) { (l || []).forEach(function (d) { if (d.id === id) d.traite = traite; }); return idbSet("demandes", l || []); });
      },
      remove: function (id) {
        if (mode === "serveur") return post("demande-suppr", { id: id });
        return idbGet("demandes").then(function (l) { return idbSet("demandes", (l || []).filter(function (d) { return d.id !== id; })); });
      }
    },

    /* Paiement en ligne (Stripe) et dons reçus : uniquement avec le serveur. */
    pay: {
      intent: function (d) { return post("pay-intent", d); },
      done: function (id, donateur) { return post("pay-done", { id: id, donateur: donateur || {} }); },
      dons: function () {
        if (mode !== "serveur") return Promise.resolve([]);
        return fetchJSON(API + "?action=dons&t=" + Date.now(), { cache: "no-store", credentials: "same-origin" }).then(function (j) { return j.dons; });
      }
    },

    /* Tirelire quotidienne personnelle. Serveur : api.php ; sans serveur : gardée sur l'appareil. */
    tl: (function () {
      var LS = "lagriba.tl.demo";
      function local(fn) {
        var all; try { all = JSON.parse(localStorage.getItem(LS) || "{}"); } catch (e) { all = {}; }
        return new Promise(function (ok, ko) {
          try { var r = fn(all); localStorage.setItem(LS, JSON.stringify(all)); ok(r); } catch (e) { ko(e); }
        });
      }
      function op(action, data) {
        if (mode === "serveur") return post(action, data);
        return local(function (all) {
          var t = data.t, tl = all[t];
          if (action === "tl-create") {
            t = "D" + Math.random().toString(36).slice(2, 14) + Date.now().toString(36) + "xxxxxxxxxxxx"; t = t.replace(/[^A-Za-z0-9]/g, "").slice(0, 24);
            tl = all[t] = { id: t.slice(1, 7).toUpperCase(), cree: new Date().toISOString(), debut: data.jour, cycle: 1, etat: "ouverte", pieces: [], corrections: [], historique: [] };
            ["nom", "piece", "mode", "objectif", "dateFin", "projet", "heure", "tz", "langue", "email", "telephone"].forEach(function (k) { if (data[k] !== undefined) tl[k] = data[k]; });
            return { t: t, tirelire: tl };
          }
          if (!tl) { var e = new Error("Tirelire introuvable."); e.status = 404; throw e; }
          if (action === "tl-coin") tl.pieces.push({ j: data.jour, m: Math.round(Number(data.montant) * 100) / 100, k: data.type || "plus", t: new Date().toISOString() });
          if (action === "tl-fix") tl.corrections.push({ date: new Date().toISOString(), retire: tl.pieces.splice(data.i, 1)[0] });
          if (action === "tl-journal") return { pieces: tl.pieces.map(function (p, i) { return { id: i + 1, cycle: tl.cycle, jour: p.j, montant: p.m, type: p.k, cree: p.t, retire: null }; }).reverse() };
          if (action === "tl-set") ["nom", "piece", "mode", "objectif", "dateFin", "projet", "heure", "email", "telephone"].forEach(function (k) { if (data[k] !== undefined) tl[k] = data[k]; });
          if (action === "tl-paid") { tl.etat = "payee"; tl.paiement = { date: new Date().toISOString(), via: data.via, montant: tl.pieces.reduce(function (a, p) { return a + p.m; }, 0) }; }
          if (action === "tl-new") {
            tl.historique.push({ cycle: tl.cycle, debut: tl.debut, total: tl.pieces.reduce(function (a, p) { return a + p.m; }, 0), paiement: tl.paiement || null });
            tl.cycle++; tl.pieces = []; tl.corrections = []; tl.etat = "ouverte"; delete tl.paiement; tl.debut = data.jour;
          }
          return { tirelire: tl };
        });
      }
      return {
        create: function (d) { return op("tl-create", d); },
        get: function (t) { return op("tl-get", { t: t }); },
        coin: function (t, montant, type, jour) { return op("tl-coin", { t: t, montant: montant, type: type, jour: jour }); },
        fix: function (t, i) { return op("tl-fix", { t: t, i: i }); },
        set: function (t, d) { var x = { t: t }; Object.keys(d).forEach(function (k) { x[k] = d[k]; }); return op("tl-set", x); },
        paid: function (t, via) { return op("tl-paid", { t: t, via: via }); },
        renew: function (t, jour) { return op("tl-new", { t: t, jour: jour }); },
        journal: function (t) { return op("tl-journal", { t: t }).then(function (j) { return j.pieces; }); },
        find: function (telephone, code) {
          if (mode !== "serveur") return Promise.reject(new Error("Disponible seulement sur le site en ligne."));
          return post("tl-find", { telephone: telephone, code: code }).then(function (j) { return j.tirelires; });
        },
        detail: function (t) { return fetchJSON(API + "?action=tl-detail&t=" + encodeURIComponent(t) + "&r=" + Date.now(), { cache: "no-store", credentials: "same-origin" }); },
        remove: function (t) { return post("tl-delete", { t: t }); },
        feed: function () { return fetchJSON(API + "?action=tl-feed&r=" + Date.now(), { cache: "no-store", credentials: "same-origin" }).then(function (j) { return j.pieces; }); },
        list: function () {
          if (mode !== "serveur") return local(function (all) { return Object.keys(all).map(function (k) { var x = all[k]; return x; }); });
          return fetchJSON(API + "?action=tl-list&t=" + Date.now(), { cache: "no-store", credentials: "same-origin" }).then(function (j) { j.tirelires.base = j.base; return j.tirelires; });
        }
      };
    })(),

    /* Réglages privés, jamais publiés dans le contenu du site (clé secrète, e-mail de notification). */
    config: {
      get: function () {
        if (mode !== "serveur") return Promise.resolve({ stripe: false, notifEmail: "", demo: true });
        return fetchJSON(API + "?action=config&t=" + Date.now(), { cache: "no-store", credentials: "same-origin" });
      },
      save: function (d) { return post("config-save", d); }
    },

    /* Authentification (mode serveur). En mode démo, l'administration est ouverte. */
    auth: {
      /* lien secret « ?modifier=… » : ouvre l'administration sans mot de passe */
      cle: function (k) {
        if (mode !== "serveur") return Promise.resolve({ connecte: true });
        return post("cle", { cle: k });
      },
      status: function () {
        if (mode !== "serveur") return Promise.resolve({ connecte: true, configure: true, demo: true });
        return fetchJSON(API + "?action=me", { cache: "no-store", credentials: "same-origin" });
      },
      login: function (motDePasse) {
        return fetchJSON(API + "?action=login", {
          method: "POST", credentials: "same-origin",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify({ motDePasse: motDePasse })
        });
      },
      setup: function (motDePasse) {
        return fetchJSON(API + "?action=setup", {
          method: "POST", credentials: "same-origin",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify({ motDePasse: motDePasse })
        });
      },
      change: function (ancien, nouveau) {
        return fetchJSON(API + "?action=password", {
          method: "POST", credentials: "same-origin",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ancien: ancien, nouveau: nouveau })
        });
      },
      logout: function () {
        if (mode !== "serveur") return Promise.resolve();
        return fetchJSON(API + "?action=logout", { method: "POST", credentials: "same-origin" }).catch(function () {});
      }
    }
  };

  /* ---------- Utilitaires communs ---------- */
  Store.util = {
    esc: function (s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    },
    LANGS: ["fr", "en", "he"],
    LOCALE: { fr: "fr-FR", en: "en-IE", he: "he-IL" },
    /* Texte dans la langue voulue : un texte traduit est un objet { fr, en, he }. */
    tr: function (v, lang) {
      if (v == null) return "";
      if (typeof v !== "object") return String(v);
      return v[lang] || v.fr || v.en || v.he || "";
    },
    euro: function (n, lang) {
      var v = Math.round(Number(n) * 100) / 100;
      return new Intl.NumberFormat(Store.util.LOCALE[lang] || "fr-FR", {
        style: "currency", currency: "EUR", minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2
      }).format(v);
    },
    youtube: function (url) {
      var m = String(url || "").match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
      return m ? m[1] : null;
    },
    vimeo: function (url) {
      var m = String(url || "").match(/vimeo\.com\/(?:video\/)?(\d+)/);
      return m ? m[1] : null;
    }
  };

  global.LagribaStore = Store;
})(window);
