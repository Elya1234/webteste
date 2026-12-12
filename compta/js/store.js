/* =====================================================================
   Compta Facile — données : sauvegarde locale (navigateur), entreprises,
   exercices, utilitaires de formatage.
   ===================================================================== */
'use strict';

const DB_KEY = 'compta-facile-v1';

/* ---------- Utilitaires ---------- */
const U = {
  uid: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
  r2: n => Math.round((Number(n) || 0) * 100 + Number.EPSILON * (n >= 0 ? 1 : -1)) / 100,
  num: v => {
    if (typeof v === 'number') return v;
    if (v == null) return 0;
    let s = String(v).trim().replace(/\s| |€/g, '');
    if (/^-?[\d.]*,\d+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  },
  eur: (n, dec = 2) => (Number(n) || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: dec, maximumFractionDigits: dec }),
  nb: (n, dec = 2) => (Number(n) || 0).toLocaleString('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec }),
  pct: n => (Number(n) || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' %',
  today: () => new Date().toISOString().slice(0, 10),
  dfr: d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '',
  dlong: d => d ? new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '',
  mois: m => ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][m],
  addDays: (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); },
  addMonths: (d, n) => { const x = new Date(d + 'T12:00:00'); const day = x.getDate(); x.setDate(1); x.setMonth(x.getMonth() + n); const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); x.setDate(Math.min(day, last)); return x.toISOString().slice(0, 10); },
  lastDay: (y, m) => new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10), // m : 0-11
  ymd: (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
  daysBetween: (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000),
  esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
  norm: s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''),
  sum: (arr, f = x => x) => U.r2(arr.reduce((a, x) => a + (Number(f(x)) || 0), 0)),
  native: () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()),
  download: (name, content, type = 'text/plain;charset=utf-8') => {
    const blob = content instanceof Blob ? content : new Blob([content], { type });
    if (U.native()) { U.partager(name, blob); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  clone: o => JSON.parse(JSON.stringify(o)),
  /* Application mobile : enregistre le fichier puis ouvre le menu de partage (e-mail, Drive, Fichiers, imprimer…) */
  partager(name, blob) {
    const { Filesystem, Share } = window.Capacitor.Plugins;
    const r = new FileReader();
    r.onload = async () => {
      try {
        const res = await Filesystem.writeFile({ path: name.replace(/[^\w.\-]+/g, '_'), data: String(r.result).split(',')[1], directory: 'CACHE' });
        await Share.share({ title: name, files: [res.uri] });
      } catch (e) { if (!/cancel/i.test(e.message || '')) UI.toast('Partage impossible : ' + (e.message || e), 'error'); }
    };
    r.readAsDataURL(blob);
  },
};

/* ---------- Modèle ---------- */
function newCompany(info = {}) {
  const y = new Date().getFullYear();
  return {
    id: U.uid(),
    info: Object.assign({
      nom: '', forme: 'micro', activite: 'services_bic', regimeTva: 'franchise', periodiciteTva: 'mensuelle',
      tvaSurDebits: false, microPeriodicite: 'trimestrielle', versementLiberatoire: false, acre: false,
      caisse: 'ssi', siren: '', tvaIntra: '', adresse: '', cp: '', ville: '', email: '', tel: '', iban: '', bic: '',
      capital: 0, dateCreation: U.today(), exerciceDebut: `${y}-01-01`, exerciceFin: `${y}-12-31`,
      partsFiscales: 1, autresRevenus: 0, mentionsFacture: '', conditionsPaiement: 'Paiement à 30 jours',
      penalites: 'En cas de retard de paiement : pénalités au taux de 3 fois le taux d\'intérêt légal et indemnité forfaitaire de 40 € pour frais de recouvrement (art. L441-10 du Code de commerce).',
      prefixeFacture: 'F', logo: '',
    }, info),
    ouverture: { banque: 0, caisse: 0, date: '' },
    operations: [],
    factures: [],
    immos: [],
    rules: [],
    declarations: [],
    checklist: {},
    createdAt: new Date().toISOString(),
  };
}

/* ============ Coffre à justificatifs (IndexedDB) ============
   Les fichiers (photos, PDF) sont rangés dans IndexedDB, qui offre bien plus de place que
   localStorage. Les données comptables gardent seulement l'empreinte du fichier (sha-256,
   la même que celle du serveur). Tant qu'un fichier n'est pas rangé, il reste dans les
   données : rien n'est jamais retiré avant d'être bien enregistré ailleurs. */
const Coffre = {
  db: null, cache: new Map(), ok: new Set(), enCours: new Map(),
  dispo() { return !!(window.indexedDB && window.crypto && crypto.subtle); },
  ouvrir() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('compta-facile-fichiers', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('f');
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('bloqué'));
    });
  },
  /* Lit tous les fichiers rangés (au démarrage), sans jamais bloquer plus de 3 s */
  charger() {
    if (!this.dispo()) return Promise.resolve();
    const lire = this.ouvrir().then(db => new Promise(res => {
      const t = db.transaction('f', 'readonly'); const st = t.objectStore('f');
      const req = st.openCursor();
      req.onsuccess = () => { const c = req.result; if (c) { this.cache.set(c.key, c.value); this.ok.add(c.key); c.continue(); } else res(); };
      req.onerror = () => res();
    })).catch(() => {});
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    return Promise.race([lire, new Promise(r => setTimeout(r, 3000))]);
  },
  async empreinte(s) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  },
  /* Range un justificatif ; une fois sûr qu'il est écrit, réenregistre les données allégées */
  ranger(j) {
    if (!this.dispo() || this.enCours.has(j.data)) return;
    const data = j.data;
    const p = (async () => {
      const h = j.h || await this.empreinte(data);
      j.h = h;
      if (!this.ok.has(h)) {
        const db = await this.ouvrir();
        await new Promise((res, rej) => { const t = db.transaction('f', 'readwrite'); t.objectStore('f').put(data, h); t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
        this.ok.add(h);
      }
      this.cache.set(h, data);
      Store.ecrire();
    })().catch(() => {}).finally(() => this.enCours.delete(data));
    this.enCours.set(data, p);
  },
  /* Remet le contenu des fichiers dans les données en mémoire */
  hydrater(data) {
    for (const c of Object.values(data.companies || {})) for (const o of (c.operations || [])) {
      const j = o.justif;
      if (j && !j.data && j.h && this.cache.has(j.h)) j.data = this.cache.get(j.h);
    }
  },
  /* Efface tous les fichiers de l'appareil (déconnexion avec effacement, autre compte) */
  vider() {
    this.cache.clear(); this.ok.clear();
    if (!this.dispo()) return;
    this.ouvrir().then(db => { db.transaction('f', 'readwrite').objectStore('f').clear(); }).catch(() => {});
  },
  /* Espace occupé sur l'appareil */
  async usage() {
    let fichiers = 0; this.cache.forEach(v => { fichiers += v.length; });
    const donnees = (localStorage.getItem(DB_KEY) || '').length;
    let quota = null, utilise = null;
    try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); quota = e.quota; utilise = e.usage; } } catch (e) { /* inconnu */ }
    return { fichiers, nbFichiers: this.cache.size, donnees, quota, utilise, persistant: navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted().catch(() => false) : false };
  },
};

const Store = {
  data: null,
  listeners: [],

  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(DB_KEY) || 'null'); } catch (e) { d = null; }
    this.utiliser(d);
  },

  /* Installe un jeu de données (chargé, restauré ou reçu du serveur) */
  utiliser(d) {
    this.data = d;
    if (!this.data || typeof this.data !== 'object') this.data = { version: 1, currentId: null, companies: {}, rates: null, exoOffset: 0 };
    if (!this.data.companies) this.data.companies = {};
    this.data.rates = Object.assign(U.clone(DEFAULT_RATES), this.data.rates || {});
    this.data.rates.ir = (this.data.rates.ir || DEFAULT_RATES.ir).map(t => ({ jusqua: t.jusqua === null ? Infinity : t.jusqua, taux: t.taux }));
    if (this.data.currentId && !this.data.companies[this.data.currentId]) this.data.currentId = Object.keys(this.data.companies)[0] || null;
    Coffre.hydrater(this.data);
  },

  /* Écrit sur l'appareil ; les fichiers déjà rangés dans le coffre n'y sont pas recopiés */
  ecrire() {
    const aRanger = [];
    const json = JSON.stringify(this.data, (k, v) => {
      if (v === Infinity) return null;
      if (k === 'justif' && v && typeof v.data === 'string' && v.data.startsWith('data:')) {
        if (v.h && Coffre.ok.has(v.h)) { const w = Object.assign({}, v); delete w.data; return w; }
        aRanger.push(v);
      }
      return v;
    });
    let ok = true;
    try { localStorage.setItem(DB_KEY, json); } catch (e) { ok = false; }
    aRanger.forEach(j => Coffre.ranger(j));
    // s'il reste des fichiers à ranger, l'écriture sera refaite automatiquement juste après
    return ok || (aRanger.length > 0 && Coffre.dispo());
  },

  save() {
    if (!this.ecrire()) UI.toast('Espace de stockage de l\'appareil plein : exportez une sauvegarde (Outils › Export) et retirez des justificatifs volumineux.', 'error', 9000);
    this.listeners.forEach(f => f());
  },

  get rates() { return this.data.rates; },
  get c() { return this.data.companies[this.data.currentId] || null; },
  get info() { return this.c ? this.c.info : null; },

  companies() { return Object.values(this.data.companies); },
  addCompany(info) { const c = newCompany(info); this.data.companies[c.id] = c; this.data.currentId = c.id; this.data.exoOffset = 0; this.save(); return c; },
  switchCompany(id) { if (this.data.companies[id]) { this.data.currentId = id; this.data.exoOffset = 0; this.save(); } },
  deleteCompany(id) { delete this.data.companies[id]; this.data.currentId = Object.keys(this.data.companies)[0] || null; this.save(); },

  /* ----- Exercice sélectionné (offset en années par rapport à l'exercice de référence) ----- */
  exo(offset = this.data.exoOffset || 0) {
    const i = this.info;
    if (!i) return null;
    const debut = U.addMonths(i.exerciceDebut, offset * 12);
    const fin = U.addMonths(i.exerciceFin, offset * 12);
    return { debut, fin, offset, label: debut.slice(0, 4) === fin.slice(0, 4) ? fin.slice(0, 4) : `${debut.slice(0, 4)}-${fin.slice(0, 4)}` };
  },
  exoList() {
    const c = this.c; if (!c) return [];
    const dates = c.operations.map(o => o.date).concat(c.factures.map(f => f.date)).filter(Boolean).sort();
    const base = this.exo(0);
    let min = 0, max = 0;
    if (dates.length) {
      const yd = d => Math.floor(U.daysBetween(base.debut, d) / 365.25);
      min = Math.min(0, yd(dates[0])); max = Math.max(0, yd(dates[dates.length - 1]));
    }
    min = Math.min(min, this.data.exoOffset || 0, -1); max = Math.max(max, this.data.exoOffset || 0, 1);
    const out = []; for (let k = min; k <= max; k++) out.push(this.exo(k));
    return out;
  },
  setExo(offset) { this.data.exoOffset = offset; this.save(); },

  /* ----- Opérations ----- */
  upsertOp(op) {
    const c = this.c;
    const i = c.operations.findIndex(o => o.id === op.id);
    if (i >= 0) c.operations[i] = op; else { op.id = op.id || U.uid(); c.operations.push(op); }
    this.save(); return op;
  },
  deleteOp(id) { const c = this.c; c.operations = c.operations.filter(o => o.id !== id); this.save(); },
};

/* ---------- Profil : raccourcis lisibles ---------- */
const P = {
  isMicro: () => Store.info && Store.info.forme === 'micro',
  isSociete: () => Store.info && FORMES[Store.info.forme] && FORMES[Store.info.forme].societe,
  isIS: () => { const i = Store.info; return !!i && i.forme !== 'micro' && (i.impot ? i.impot === 'is' : FORMES[i.forme].regime === 'is'); },
  hasTva: () => Store.info && Store.info.regimeTva !== 'franchise',
  /* Profession libérale au réel, à l'impôt sur le revenu : déclaration 2035 (BNC) */
  isBNC: () => { const i = Store.info; return !!i && i.forme !== 'micro' && !P.isIS() && i.activite === 'bnc'; },
  catsFor(type) {
    const soc = P.isSociete();
    return CATEGORIES.filter(c => c.type === type && (!c.pour || (c.pour === 'societe') === soc));
  },
};
