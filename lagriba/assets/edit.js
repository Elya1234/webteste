/* Lagriba — modification directe sur le site.
 * L'administrateur voit exactement le site public et le modifie sur place :
 * cliquer sur un texte pour l'écrire, « Changer la photo », ajouter, déplacer, supprimer.
 * Tout est enregistré automatiquement.
 * Accès : lien secret « ?modifier=… » (gardé ensuite sur l'appareil), ou session administrateur. */
(function () {
  "use strict";
  var L, S, editing = false, saveT = null, pending = false, fileInput = null;
  var $ = function (id) { return document.getElementById(id); };

  var TXT = {
    fr: {
      bar: "Mode modification", version: "Vous modifiez la version", langs: { fr: "française", en: "anglaise", he: "hébraïque" },
      saved: "Enregistré ✓", saving: "Enregistrement…", unsaved: "Modifications en attente", settings: "Dons, demandes & paiement", done: "Terminer",
      edit: "Modifier le site", photo: "Changer la photo", bg: "Changer l'image de fond", logo: "Changer le logo",
      del: "Supprimer", left: "Avant", right: "Après", modify: "Modifier", sendFail: "Envoi impossible : ",
      confirmDel: "Supprimer cet élément ?", tip: "Cliquez sur un texte pour l'écrire. Les changements s'enregistrent tout seuls.",
      add: { projectList: "Ajouter un projet", gallery: "Ajouter des photos ou vidéos", coins: "Ajouter une pièce", motifs: "Ajouter un motif", berachaTypes: "Ajouter un type", hours: "Ajouter un horaire", institList: "Ajouter une institution", photos: "Ajouter des photos" },
      amount: "Montant en euros (ex. 5 ou 0,50) :", label: "Texte :", newProject: "Nouveau projet", newText: "Nouveau",
      title: "Titre", text: "Texte", goal: "Objectif (€)", collected: "Déjà collecté (€)", category: "Catégorie", newCat: "+ Nouvelle catégorie…",
      catName: "Nom de la nouvelle catégorie :", replace: "Remplacer la photo / vidéo", close: "Fermer", uploading: "Envoi en cours… ",
      sec: { projets: "Nos actions", apropos: "Bienvenue", ghriba: "De Safed à Jérusalem", catalogue: "Catalogue", beracha: "Bénédiction", rib: "Coordonnées bancaires", contact: "Contact", texte: "Section texte et photo", photos: "Section galerie", video: "Section vidéo" },
      up: "Monter la section", down: "Descendre la section", hide: "Masquer pour le public", show: "Afficher au public", hiddenNote: "Masquée — invisible pour les visiteurs",
      delSec: "Supprimer la section", confirmDelSec: "Supprimer toute cette section ?", addSec: "Ajouter une section ici", chooseSec: "Quel type de section ajouter ?",
      types: { texte: ["Texte et photo", "Un titre, un texte et une grande photo à côté"], photos: ["Galerie de photos", "Un titre et autant de photos que vous voulez"], video: ["Vidéo", "Un titre, une vidéo et un texte"] },
      newSection: "Nouvelle section", newSectionText: "Écrivez ici votre texte.", color: "Couleur", vid: "Changer la vidéo", flip: "Photo à gauche / à droite", cancel: "Annuler",
      write: "Écrire ici…", expired: "Le lien de modification n'est plus valide."
    },
    en: {
      bar: "Edit mode", version: "You are editing the", langs: { fr: "French version", en: "English version", he: "Hebrew version" },
      saved: "Saved ✓", saving: "Saving…", unsaved: "Unsaved changes", settings: "Donations, requests & payment", done: "Done",
      edit: "Edit the site", photo: "Change photo", bg: "Change background", logo: "Change logo",
      del: "Delete", left: "Before", right: "After", modify: "Edit", sendFail: "Upload failed: ",
      confirmDel: "Delete this item?", tip: "Click any text to type. Changes are saved automatically.",
      add: { projectList: "Add a project", gallery: "Add photos or videos", coins: "Add a coin", motifs: "Add a purpose", berachaTypes: "Add a type", hours: "Add a time", institList: "Add an institution", photos: "Add photos" },
      amount: "Amount in euros (e.g. 5 or 0.50):", label: "Text:", newProject: "New project", newText: "New",
      title: "Title", text: "Text", goal: "Goal (€)", collected: "Already raised (€)", category: "Category", newCat: "+ New category…",
      catName: "Name of the new category:", replace: "Replace photo / video", close: "Close", uploading: "Uploading… ",
      sec: { projets: "Our projects", apropos: "Welcome", ghriba: "From Safed to Jerusalem", catalogue: "Gallery", beracha: "Blessing", rib: "Bank details", contact: "Contact", texte: "Text & photo section", photos: "Gallery section", video: "Video section" },
      up: "Move section up", down: "Move section down", hide: "Hide from visitors", show: "Show to visitors", hiddenNote: "Hidden — visitors cannot see it",
      delSec: "Delete section", confirmDelSec: "Delete this whole section?", addSec: "Add a section here", chooseSec: "What kind of section?",
      types: { texte: ["Text & photo", "A title, some text and a large photo beside it"], photos: ["Photo gallery", "A title and as many photos as you like"], video: ["Video", "A title, a video and some text"] },
      newSection: "New section", newSectionText: "Write your text here.", color: "Colour", vid: "Change video", flip: "Photo left / right", cancel: "Cancel",
      write: "Type here…", expired: "This edit link is no longer valid."
    },
    he: {
      bar: "מצב עריכה", version: "אתם עורכים את", langs: { fr: "הגרסה הצרפתית", en: "הגרסה האנגלית", he: "הגרסה העברית" },
      saved: "נשמר ✓", saving: "שומר…", unsaved: "שינויים ממתינים", settings: "תרומות, בקשות ותשלום", done: "סיום",
      edit: "עריכת האתר", photo: "החלפת תמונה", bg: "החלפת רקע", logo: "החלפת לוגו",
      del: "מחיקה", left: "לפני", right: "אחרי", modify: "עריכה", sendFail: "ההעלאה נכשלה: ",
      confirmDel: "למחוק פריט זה?", tip: "לחצו על טקסט כדי לכתוב. השינויים נשמרים אוטומטית.",
      add: { projectList: "הוספת פרויקט", gallery: "הוספת תמונות או סרטונים", coins: "הוספת מטבע", motifs: "הוספת מטרה", berachaTypes: "הוספת סוג", hours: "הוספת שעה", institList: "הוספת מוסד", photos: "הוספת תמונות" },
      amount: "סכום באירו (למשל 5 או 0.50):", label: "טקסט:", newProject: "פרויקט חדש", newText: "חדש",
      title: "כותרת", text: "טקסט", goal: "יעד (€)", collected: "נאסף עד כה (€)", category: "קטגוריה", newCat: "+ קטגוריה חדשה…",
      catName: "שם הקטגוריה החדשה:", replace: "החלפת תמונה / סרטון", close: "סגירה", uploading: "מעלה… ",
      sec: { projets: "הפעילות שלנו", apropos: "ברוכים הבאים", ghriba: "מצפת לירושלים", catalogue: "גלריה", beracha: "ברכה", rib: "פרטי בנק", contact: "צור קשר", texte: "מקטע טקסט ותמונה", photos: "מקטע גלריה", video: "מקטע וידאו" },
      up: "העלאת המקטע", down: "הורדת המקטע", hide: "הסתרה מהציבור", show: "הצגה לציבור", hiddenNote: "מוסתר — המבקרים לא רואים אותו",
      delSec: "מחיקת המקטע", confirmDelSec: "למחוק את כל המקטע?", addSec: "הוספת מקטע כאן", chooseSec: "איזה סוג מקטע להוסיף?",
      types: { texte: ["טקסט ותמונה", "כותרת, טקסט ותמונה גדולה לצדו"], photos: ["גלריית תמונות", "כותרת וכמה תמונות שתרצו"], video: ["וידאו", "כותרת, סרטון וטקסט"] },
      newSection: "מקטע חדש", newSectionText: "כתבו כאן את הטקסט.", color: "צבע", vid: "החלפת סרטון", flip: "תמונה מימין / משמאל", cancel: "ביטול",
      write: "כתבו כאן…", expired: "קישור העריכה אינו תקף עוד."
    }
  };
  function T(k) { var l = L ? L.lang() : "fr"; return (TXT[l] || TXT.fr)[k]; }
  var ICO = {
    pen: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    cam: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="4"/></svg>',
    bin: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
    prev: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M15 6l-6 6 6 6"/></svg>',
    next: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M9 6l6 6-6 6"/></svg>',
    up: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 15l6-6 6 6"/></svg>',
    down: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 9l6 6 6-6"/></svg>',
    eye: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeoff: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/></svg>',
    flip: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 7h13l-3-3M17 17H4l3 3"/></svg>',
    vid: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3z"/></svg>',
    plus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M5 12h14"/></svg>'
  };

  /* ---------- données ---------- */
  function site() { return L.site(); }
  function parts(path) { return path.split("."); }
  function getP(path) { return parts(path).reduce(function (o, k) { return o == null ? o : o[k]; }, site()); }
  function parentOf(path) { var p = parts(path), k = p.pop(); return { obj: p.length ? getP(p.join(".")) : site(), key: k }; }
  var PLAIN = /^(rib|contact|ghriba\.banque)\.|\.(photo|src|id|categorie|type|poster|logo|hebreu|contactNom|email|whatsapp|allodons|video|sens|accent)$/;
  function setP(path, val) {
    var p = parentOf(path); if (!p.obj) return;
    var cur = p.obj[p.key], l = L.lang();
    if (typeof cur === "number") { p.obj[p.key] = Number(String(val).replace(",", ".").replace(/[^\d.]/g, "")) || 0; return; }
    if (PLAIN.test(path)) { p.obj[p.key] = val; return; }
    if (!cur || typeof cur !== "object") cur = p.obj[p.key] = { fr: cur || "", en: cur || "", he: cur || "" };
    /* tant qu'une langue n'a pas été traduite séparément, elle suit le texte écrit */
    var before = cur[l] || "";
    ["fr", "en", "he"].forEach(function (x) { if (x !== l && (cur[x] || "") === before) cur[x] = val; });
    cur[l] = val;
  }
  function trVal(v) { return L.tr(v); }
  function blank(txt) { return { fr: txt, en: txt, he: txt }; }
  function list(path) { var v = getP(path); if (!Array.isArray(v)) { var p = parentOf(path); v = p.obj[p.key] = []; } return v; }

  /* ---------- enregistrement automatique ---------- */
  function status(k) { var el = $("edStatus"); if (el) { el.textContent = T(k); el.className = "ed-status " + k; } }
  function changed() {
    pending = true; status("unsaved");
    clearTimeout(saveT); saveT = setTimeout(save, 700);
  }
  function save() {
    if (!pending) return Promise.resolve();
    pending = false; status("saving");
    return S.save(site()).then(function () { if (!pending) status("saved"); }).catch(function (e) {
      if (e.status === 401) return relogin().then(function () { pending = true; return save(); });
      pending = true; status("unsaved"); L.toast(e.message);
    });
  }
  function relogin() {
    var k = storedKey();
    return k ? S.auth.cle(k) : Promise.reject(new Error(T("expired")));
  }

  /* ---------- envoi de fichiers ---------- */
  function pickFiles(accept, multiple, cb) {
    if (!fileInput) { fileInput = document.createElement("input"); fileInput.type = "file"; fileInput.hidden = true; document.body.appendChild(fileInput); }
    fileInput.accept = accept; fileInput.multiple = !!multiple; fileInput.value = "";
    fileInput.onchange = function () { var f = Array.prototype.slice.call(fileInput.files); if (f.length) cb(f); };
    fileInput.click();
  }
  function upload(file) {
    L.toast(T("uploading") + "0 %");
    return S.upload(file, function (r) { L.toast(T("uploading") + Math.round(r * 100) + " %"); })
      .then(function (r) { return typeof r === "string" ? { url: r, type: /^video\//.test(file.type) ? "video" : "image" } : r; })
      .catch(function (e) { L.toast(T("sendFail") + e.message); throw e; });
  }
  function changeImage(path) {
    pickFiles("image/*", false, function (f) {
      upload(f[0]).then(function (r) {
        var old = getP(path); setP(path, r.url);
        if (old && /^(uploads\/|idb:)/.test(old)) S.removeMedia(old);
        changed(); L.render(); L.toast(T("saved"));
      });
    });
  }

  /* ---------- textes ---------- */
  function decorateText(el) {
    if (el.closest(".ed-ui")) return;
    var path = el.getAttribute("data-bind") || el.getAttribute("data-e");
    if (!path || el.getAttribute("contenteditable") === "true") return;
    el.setAttribute("contenteditable", "true");
    el.setAttribute("spellcheck", "true");
    el.setAttribute("data-ph", T("write"));
    el.classList.add("ed-text");
    el.addEventListener("input", onInput);
    el.addEventListener("paste", onPaste);
    el.addEventListener("keydown", onKey);
  }
  function onInput(e) {
    var el = e.currentTarget, path = el.getAttribute("data-bind") || el.getAttribute("data-e");
    var multi = el.hasAttribute("data-multi");
    var v = el.innerText.replace(/\u00a0/g, " ");
    v = multi ? v.replace(/\n{3,}/g, "\n\n").trim() : v.replace(/\s*\n\s*/g, " ").trim();
    setP(path, v);
    if (el.hasAttribute("data-bind")) document.querySelectorAll('[data-bind="' + path + '"]').forEach(function (o) { if (o !== el) o.textContent = v; });
    changed();
  }
  function onPaste(e) {
    e.preventDefault();
    var txt = (e.clipboardData || window.clipboardData).getData("text");
    document.execCommand("insertText", false, txt);
  }
  function onKey(e) {
    if (e.key === "Enter" && !e.currentTarget.hasAttribute("data-multi")) { e.preventDefault(); e.currentTarget.blur(); }
    e.stopPropagation();
  }

  /* ---------- listes ---------- */
  var CONTAINERS = { projectList: "projets.liste", gallery: "catalogue.medias", coins: "tirelire.montants", motifs: "tirelire.motifs", berachaTypes: "beracha.types", hours: "infos.horaires", institList: "ghriba.institutions" };
  var POPUP = { "projets.liste": 1, "catalogue.medias": 1 };
  function toolbar(el) {
    if (el.querySelector(":scope > .ed-tb")) return;
    var li = el.getAttribute("data-li").split(":"), lp = li[0];
    var tb = document.createElement("span");
    tb.className = "ed-tb ed-ui";
    var b = function (act, ico, label) { return '<span role="button" tabindex="0" class="ed-btn" data-act="' + act + '" data-li="' + li.join(":") + '" title="' + L.esc(label) + '" aria-label="' + L.esc(label) + '">' + ico + "</span>"; };
    var small = /montants|motifs|types/.test(lp);
    tb.innerHTML = (POPUP[lp] || small ? b("edit", ICO.pen, T("modify")) : "") +
      (small ? "" : b("prev", ICO.prev, T("left")) + b("next", ICO.next, T("right"))) + b("del", ICO.bin, T("del"));
    el.appendChild(tb);
  }
  function addButtons() {
    Object.keys(CONTAINERS).forEach(function (id) {
      var c = $(id); if (!c) return;
      var bid = "edAdd-" + id;
      if ($(bid)) return;
      var b = document.createElement("div");
      b.className = "ed-add ed-ui ed-add-" + id; b.id = bid;
      b.innerHTML = '<span role="button" tabindex="0" class="ed-addbtn" data-act="add" data-list="' + CONTAINERS[id] + '">' + ICO.plus + "<span>" + L.esc(T("add")[id]) + "</span></span>";
      c.insertAdjacentElement("afterend", b);
    });
    document.querySelectorAll("[data-addlist]").forEach(function (c) {
      var nx = c.nextElementSibling;
      if (nx && nx.classList.contains("ed-add")) return;
      var b = document.createElement("div");
      b.className = "ed-add ed-ui";
      b.innerHTML = '<span role="button" tabindex="0" class="ed-addbtn" data-act="add" data-list="' + c.getAttribute("data-addlist") + '">' + ICO.plus + "<span>" + L.esc(T("add")[c.getAttribute("data-addlabel")] || T("newText")) + "</span></span>";
      c.insertAdjacentElement("afterend", b);
    });
  }
  function move(lp, i, d) {
    var a = list(lp), j = i + d;
    if (j < 0 || j >= a.length) return;
    var x = a[i]; a[i] = a[j]; a[j] = x;
    changed(); L.render();
  }
  function del(lp, i) {
    if (!confirm(T("confirmDel"))) return;
    var a = list(lp), x = a.splice(i, 1)[0];
    var src = x && (x.src || x.photo);
    if (src && /^(uploads\/|idb:)/.test(src)) S.removeMedia(src);
    changed(); L.render();
  }
  function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  function add(lp) {
    var a = list(lp);
    if (lp === "tirelire.montants") {
      var v = prompt(T("amount"), ""); if (v == null) return;
      v = Number(String(v).replace(",", ".")); if (!(v > 0)) return;
      a.push(v); a.sort(function (x, y) { return x - y; });
    } else if (lp === "tirelire.motifs" || lp === "beracha.types") {
      var s = prompt(T("label"), ""); if (!s) return;
      a.push(blank(s));
    } else if (/^blocs\.\d+\.photos$/.test(lp)) {
      pickFiles("image/*", true, function (files) {
        files.reduce(function (p, f) {
          return p.then(function () { return upload(f).then(function (r) { a.push({ src: r.url, legende: blank("") }); changed(); L.render(); }); });
        }, Promise.resolve()).then(function () { L.toast(T("saved")); });
      });
      return;
    } else if (lp === "ghriba.institutions") {
      a.push({ logo: "", nom: blank(T("newText")), hebreu: "", detail: blank("") });
    } else if (lp === "infos.horaires") {
      a.push({ label: blank(T("newText")), valeur: blank("…") });
    } else if (lp === "projets.liste") {
      a.push({ id: uid("p"), photo: "", titre: blank(T("newProject")), texte: blank(""), objectif: 0, collecte: 0 });
      changed(); L.render(); popup(lp, a.length - 1); return;
    } else if (lp === "catalogue.medias") {
      pickFiles("image/*,video/*", true, function (files) {
        var cats = site().catalogue.categories || [];
        var cat = (document.querySelector("#filters .filter[aria-pressed=true]") || {}).getAttribute ? document.querySelector("#filters .filter[aria-pressed=true]").getAttribute("data-f") : "*";
        if (!cat || cat === "*") cat = cats[0] ? cats[0].id : "";
        files.reduce(function (p, f) {
          return p.then(function () {
            return upload(f).then(function (r) {
              a.unshift({ id: uid("m"), type: r.type, src: r.url, categorie: cat, titre: blank(""), texte: blank("") });
              changed(); L.render();
            });
          });
        }, Promise.resolve()).then(function () { L.toast(T("saved")); });
      });
      return;
    }
    changed(); L.render();
  }
  function editItem(lp, i) {
    var a = list(lp);
    if (lp === "tirelire.montants") {
      var v = prompt(T("amount"), String(a[i]).replace(".", L.lang() === "fr" ? "," : ".")); if (v == null) return;
      v = Number(String(v).replace(",", ".")); if (!(v > 0)) return;
      a[i] = v; a.sort(function (x, y) { return x - y; });
    } else if (lp === "tirelire.motifs" || lp === "beracha.types") {
      var s = prompt(T("label"), trVal(a[i])); if (s == null) return;
      if (!a[i] || typeof a[i] !== "object") a[i] = blank(a[i] || "");
      a[i][L.lang()] = s;
    } else return popup(lp, i);
    changed(); L.render();
  }

  /* ---------- fenêtre de modification (projet, photo du catalogue) ---------- */
  function popup(lp, i) {
    var item = list(lp)[i]; if (!item) return;
    var isMedia = lp === "catalogue.medias", base = lp + "." + i;
    closePopup();
    var cats = site().catalogue.categories || [];
    var val = function (k) { return L.esc(trVal(item[k]) || ""); };
    var h = '<div class="ed-pop ed-ui" id="edPop" role="dialog" aria-modal="true"><div class="ed-pop-card">' +
      '<div class="ed-pop-media" id="edPopMedia"></div>' +
      '<span role="button" tabindex="0" class="ed-chip" data-act="pop-file">' + ICO.cam + "<span>" + L.esc(isMedia ? T("replace") : T("photo")) + "</span></span>" +
      '<label class="ed-f"><span>' + L.esc(T("title")) + '</span><input id="edPopTitre" value="' + val("titre") + '"></label>' +
      '<label class="ed-f"><span>' + L.esc(T("text")) + '</span><textarea id="edPopTexte" rows="3">' + val("texte") + "</textarea></label>" +
      (isMedia ? '<label class="ed-f"><span>' + L.esc(T("category")) + '</span><select id="edPopCat">' +
        cats.map(function (c) { return '<option value="' + L.esc(c.id) + '"' + (c.id === item.categorie ? " selected" : "") + ">" + L.esc(trVal(c.nom)) + "</option>"; }).join("") +
        '<option value="__new">' + L.esc(T("newCat")) + "</option></select></label>"
        : '<div class="ed-row"><label class="ed-f"><span>' + L.esc(T("goal")) + '</span><input id="edPopGoal" type="number" min="0" step="100" value="' + (Number(item.objectif) || 0) + '"></label>' +
          '<label class="ed-f"><span>' + L.esc(T("collected")) + '</span><input id="edPopGot" type="number" min="0" step="10" value="' + (Number(item.collecte) || 0) + '"></label></div>') +
      '<div class="ed-pop-foot"><span role="button" tabindex="0" class="ed-chip danger" data-act="pop-del" data-li="' + lp + ":" + i + '">' + ICO.bin + "<span>" + L.esc(T("del")) + "</span></span>" +
      '<span role="button" tabindex="0" class="ed-chip gold" data-act="pop-close">' + L.esc(T("close")) + "</span></div></div></div>";
    document.body.insertAdjacentHTML("beforeend", h);
    var pop = $("edPop"); pop.setAttribute("data-li", lp + ":" + i);
    var media = function () {
      var src = isMedia ? item.src : item.photo, box = $("edPopMedia");
      if (!src) { box.innerHTML = ""; box.classList.add("empty"); return; }
      box.classList.remove("empty");
      S.resolve(src).then(function (u) { box.innerHTML = isMedia && item.type === "video" ? '<video src="' + L.esc(u) + '" muted controls playsinline></video>' : '<img alt="" src="' + L.esc(u) + '">'; });
    };
    media();
    pop._media = media;
    var bindTxt = function (id, k) { $(id).addEventListener("input", function () { setP(base + "." + k, this.value); changed(); }); };
    bindTxt("edPopTitre", "titre"); bindTxt("edPopTexte", "texte");
    if (isMedia) $("edPopCat").addEventListener("change", function () {
      var v = this.value;
      if (v === "__new") {
        var n = prompt(T("catName"), ""); if (!n) { this.value = item.categorie || ""; return; }
        v = uid("c"); cats.push({ id: v, nom: blank(n) }); site().catalogue.categories = cats;
        this.insertAdjacentHTML("afterbegin", '<option value="' + v + '">' + L.esc(n) + "</option>"); this.value = v;
      }
      item.categorie = v; changed();
    });
    else {
      $("edPopGoal").addEventListener("input", function () { item.objectif = Number(this.value) || 0; changed(); });
      $("edPopGot").addEventListener("input", function () { item.collecte = Number(this.value) || 0; changed(); });
    }
    pop.addEventListener("click", function (e) { if (e.target === pop) closePopup(); });
    setTimeout(function () { $("edPopTitre").focus(); }, 50);
  }
  function closePopup() { var p = $("edPop"); if (p) { p.remove(); L.render(); } }
  function popFile() {
    var pop = $("edPop"), li = pop.getAttribute("data-li").split(":"), lp = li[0], item = list(lp)[+li[1]], isMedia = lp === "catalogue.medias";
    pickFiles(isMedia ? "image/*,video/*" : "image/*", false, function (f) {
      upload(f[0]).then(function (r) {
        var key = isMedia ? "src" : "photo", old = item[key];
        item[key] = r.url; if (isMedia) item.type = r.type;
        if (old && /^(uploads\/|idb:)/.test(old)) S.removeMedia(old);
        changed(); pop._media(); L.toast(T("saved"));
      });
    });
  }

  /* ---------- photos ---------- */
  var IMAGES = [
    { sel: ".hero", path: "general.fond", label: "bg", cls: "ed-img-hero" },
    { sel: "#brandLogo", path: "general.logo", label: "logo", cls: "ed-img-logo" },
    { sel: "#berachaPhoto", path: "beracha.photo", label: "photo", cls: "" }
  ];
  function imgButton(el, path, label, cls) {
    if (el.querySelector(":scope > .ed-imgbtn")) return;
    var b = document.createElement("span"), vid = el.getAttribute("data-vid");
    b.className = "ed-imgbtn ed-ui " + (cls || "");
    b.innerHTML = (vid ? '<span role="button" tabindex="0" class="ed-chip gold" data-act="vid" data-path="' + vid + '">' + ICO.vid + "<span>" + L.esc(T("vid")) + "</span></span>" : "") +
      '<span role="button" tabindex="0" class="ed-chip" data-act="img" data-path="' + path + '">' + ICO.cam + "<span>" + L.esc(T(label)) + "</span></span>";
    el.appendChild(b);
  }

  /* ---------- structure : sections ---------- */
  function mainEl() { return document.querySelector("main.content"); }
  function sectionIds() { return Array.prototype.map.call(mainEl().querySelectorAll(":scope > section"), function (s) { return s.id; }).filter(Boolean); }
  function structure() { var st = site().structure; if (!st || typeof st !== "object") st = site().structure = {}; if (!Array.isArray(st.ordre)) st.ordre = []; if (!Array.isArray(st.masques)) st.masques = []; return st; }
  function blocIndex(id) { return (site().blocs || []).map(function (b) { return b.id; }).indexOf(id); }
  function secLabel(id) {
    var names = T("sec"), i = blocIndex(id);
    if (i < 0) return names[id] || id;
    var b = site().blocs[i], ti = trVal(b.titre);
    return names[b.type || "texte"] + (ti ? " · " + ti : "");
  }
  function secTools(sec) {
    if (sec.querySelector(":scope > .ed-sec")) return;
    var id = sec.id, st = structure(), off = st.masques.indexOf(id) >= 0, isBloc = blocIndex(id) >= 0;
    var b = function (act, ico, label, extra) { return '<span role="button" tabindex="0" class="ed-btn' + (extra || "") + '" data-act="' + act + '" data-sec="' + id + '" title="' + L.esc(label) + '" aria-label="' + L.esc(label) + '">' + ico + "</span>"; };
    var bl = isBloc ? site().blocs[blocIndex(id)] : null;
    var tb = document.createElement("div");
    tb.className = "ed-sec ed-ui";
    tb.innerHTML = '<span class="ed-sec-name">' + L.esc(secLabel(id)) + "</span>" +
      b("sec-up", ICO.up, T("up")) + b("sec-down", ICO.down, T("down")) +
      (bl && (bl.type || "texte") === "texte" ? b("sec-flip", ICO.flip, T("flip")) : "") +
      b("sec-hide", off ? ICO.eyeoff : ICO.eye, off ? T("show") : T("hide"), off ? " on" : "") +
      (isBloc ? b("sec-del", ICO.bin, T("delSec"), " danger") : "") +
      (off ? '<span class="ed-sec-note">' + L.esc(T("hiddenNote")) + "</span>" : "");
    sec.insertBefore(tb, sec.firstChild);
    var add = document.createElement("div");
    add.className = "ed-secadd ed-ui";
    add.innerHTML = '<span role="button" tabindex="0" class="ed-secaddbtn" data-act="sec-add" data-sec="' + id + '">' + ICO.plus + "<span>" + L.esc(T("addSec")) + "</span></span>";
    sec.appendChild(add);
  }
  function refreshSections(scrollId) {
    document.querySelectorAll(".ed-sec, .ed-secadd").forEach(function (el) { el.remove(); });
    changed(); L.render();
    if (scrollId) { var el = $(scrollId); if (el) setTimeout(function () { el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60); }
  }
  function moveSection(id, d) {
    var ids = sectionIds(), i = ids.indexOf(id), j = i + d;
    if (i < 0 || j < 0 || j >= ids.length) return;
    ids.splice(i, 1); ids.splice(j, 0, id);
    structure().ordre = ids; refreshSections(id);
  }
  function toggleSection(id) {
    var m = structure().masques, i = m.indexOf(id);
    if (i >= 0) m.splice(i, 1); else m.push(id);
    refreshSections();
  }
  function flipSection(id) { var bl = site().blocs[blocIndex(id)]; bl.sens = bl.sens === "droite" ? "gauche" : "droite"; refreshSections(); }
  function deleteSection(id) {
    if (!confirm(T("confirmDelSec"))) return;
    var i = blocIndex(id); if (i < 0) return;
    var bl = site().blocs.splice(i, 1)[0], st = structure();
    [bl.photo, bl.video, bl.poster].concat((bl.photos || []).map(function (p) { return p.src; })).forEach(function (src) { if (src && /^(uploads\/|idb:)/.test(src)) S.removeMedia(src); });
    st.ordre = st.ordre.filter(function (x) { return x !== id; }); st.masques = st.masques.filter(function (x) { return x !== id; });
    refreshSections();
  }
  function chooseSection(after) {
    closePopup();
    var ty = T("types");
    var card = function (k, ico) { return '<span role="button" tabindex="0" class="ed-type" data-act="sec-new" data-type="' + k + '" data-sec="' + after + '">' + ico + "<b>" + L.esc(ty[k][0]) + "</b><small>" + L.esc(ty[k][1]) + "</small></span>"; };
    var pic = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/></svg>';
    var txt = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="13" y="5" width="8" height="14" rx="1.5"/><path d="M3 6h7M3 10h7M3 14h7M3 18h5"/></svg>';
    var grid = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></svg>';
    var vid = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/></svg>';
    document.body.insertAdjacentHTML("beforeend", '<div class="ed-pop ed-ui" id="edPop" role="dialog" aria-modal="true"><div class="ed-pop-card ed-types-card"><h3>' + L.esc(T("chooseSec")) + '</h3><div class="ed-types">' +
      card("texte", txt) + card("photos", grid) + card("video", vid) + '</div><div class="ed-pop-foot"><span></span><span role="button" tabindex="0" class="ed-chip" data-act="pop-x">' + L.esc(T("cancel")) + "</span></div></div></div>");
    void pic;
    $("edPop").addEventListener("click", function (e) { if (e.target === this) this.remove(); });
  }
  function newSection(type, after) {
    var p = $("edPop"); if (p) p.remove();
    var id = uid("bloc-");
    if (!Array.isArray(site().blocs)) site().blocs = [];
    site().blocs.push({ id: id, type: type, surtitre: blank(""), titre: blank(T("newSection")), texte: blank(T("newSectionText")), photo: "", photos: [], video: "", poster: "", sens: "gauche" });
    var ids = sectionIds(), i = ids.indexOf(after);
    ids.splice(i < 0 ? ids.length : i + 1, 0, id);
    structure().ordre = ids;
    refreshSections(id);
  }
  function changeVideo(path) {
    pickFiles("video/*", false, function (f) {
      upload(f[0]).then(function (r) {
        var old = getP(path); setP(path, r.url);
        if (old && /^(uploads\/|idb:)/.test(old)) S.removeMedia(old);
        changed(); L.render(); L.toast(T("saved"));
      });
    });
  }

  /* ---------- décoration après chaque affichage ---------- */
  function decorate() {
    if (!editing) return;
    document.querySelectorAll("[data-bind], [data-e]").forEach(decorateText);
    document.querySelectorAll("[data-li]").forEach(function (el) { if (!el.closest(".ed-ui")) toolbar(el); });
    document.querySelectorAll("[data-img]").forEach(function (el) { imgButton(el, el.getAttribute("data-img"), "photo"); });
    IMAGES.forEach(function (x) { var el = document.querySelector(x.sel); if (el) imgButton(el, x.path, x.label, x.cls); });
    addButtons();
    var m = mainEl(); if (m) m.querySelectorAll(":scope > section").forEach(secTools);
  }

  /* ---------- barre du haut ---------- */
  function bar() {
    var l = L.lang();
    var h = '<div class="ed-bar ed-ui" id="edBar">' +
      '<span class="ed-bar-title">' + ICO.pen + "<b>" + L.esc(T("bar")) + "</b></span>" +
      '<span class="ed-bar-ver">' + L.esc(T("version")) + " <b>" + L.esc(T("langs")[l]) + "</b></span>" +
      '<span class="ed-langs">' + ["fr", "en", "he"].map(function (x) { return '<span role="button" tabindex="0" data-act="lang" data-l="' + x + '" class="' + (x === l ? "on" : "") + '">' + { fr: "FR", en: "EN", he: "עב" }[x] + "</span>"; }).join("") + "</span>" +
      '<label class="ed-color" title="' + L.esc(T("color")) + '"><span>' + L.esc(T("color")) + '</span><input type="color" id="edColor" value="' + L.esc(/^#[0-9a-f]{6}$/i.test(site().general.accent || "") ? site().general.accent : "#c9a24b") + '"></label>' +
      '<span class="ed-status saved" id="edStatus">' + L.esc(T("saved")) + "</span>" +
      '<span class="ed-sp"></span>' +
      '<a class="ed-link" href="admin.html#beracha">' + L.esc(T("settings")) + "</a>" +
      '<span role="button" tabindex="0" class="ed-done" data-act="done">' + L.esc(T("done")) + "</span>" +
      '<span class="ed-tip">' + L.esc(T("tip")) + "</span></div>";
    var old = $("edBar"); if (old) old.remove();
    document.body.insertAdjacentHTML("afterbegin", h);
    if (pending) status("unsaved");
    var c = $("edColor");
    c.addEventListener("input", function () { site().general.accent = this.value; document.documentElement.style.setProperty("--gold", this.value); changed(); });
    c.addEventListener("change", function () { L.render(); });
  }

  function enter() {
    editing = true; window.LagribaEditing = true;
    document.body.classList.add("editing");
    $("editFab").hidden = true;
    bar(); L.render();
  }
  function leave() {
    save();
    editing = false; window.LagribaEditing = false;
    document.body.classList.remove("editing");
    document.querySelectorAll(".ed-ui").forEach(function (el) { el.remove(); });
    document.querySelectorAll("[contenteditable]").forEach(function (el) {
      el.removeAttribute("contenteditable"); el.classList.remove("ed-text");
      el.removeEventListener("input", onInput); el.removeEventListener("paste", onPaste); el.removeEventListener("keydown", onKey);
    });
    $("editFab").hidden = false;
    L.render();
  }

  /* ---------- actions (clics capturés avant ceux du site) ---------- */
  function act(a) {
    var k = a.getAttribute("data-act"), li = (a.getAttribute("data-li") || "").split(":"), lp = li[0], i = +li[1];
    if (k === "edit") editItem(lp, i);
    else if (k === "prev") move(lp, i, L.lang() === "he" ? 1 : -1);
    else if (k === "next") move(lp, i, L.lang() === "he" ? -1 : 1);
    else if (k === "del") del(lp, i);
    else if (k === "add") add(a.getAttribute("data-list"));
    else if (k === "img") changeImage(a.getAttribute("data-path"));
    else if (k === "vid") changeVideo(a.getAttribute("data-path"));
    else if (k === "sec-up") moveSection(a.getAttribute("data-sec"), -1);
    else if (k === "sec-down") moveSection(a.getAttribute("data-sec"), 1);
    else if (k === "sec-hide") toggleSection(a.getAttribute("data-sec"));
    else if (k === "sec-flip") flipSection(a.getAttribute("data-sec"));
    else if (k === "sec-del") deleteSection(a.getAttribute("data-sec"));
    else if (k === "sec-add") chooseSection(a.getAttribute("data-sec"));
    else if (k === "sec-new") newSection(a.getAttribute("data-type"), a.getAttribute("data-sec"));
    else if (k === "pop-x") { var px = $("edPop"); if (px) px.remove(); }
    else if (k === "pop-file") popFile();
    else if (k === "pop-close") closePopup();
    else if (k === "pop-del") { var p = $("edPop"); if (confirm(T("confirmDel"))) { p.remove(); var x = list(lp).splice(i, 1)[0]; var s = x && (x.src || x.photo); if (s && /^(uploads\/|idb:)/.test(s)) S.removeMedia(s); changed(); L.render(); } }
    else if (k === "lang") {
      document.querySelectorAll(".ed-add, .ed-imgbtn, .ed-tb, .ed-sec, .ed-secadd").forEach(function (el) { el.remove(); });
      L.setLang(a.getAttribute("data-l"), false); bar();
    }
    else if (k === "done") leave();
  }
  document.addEventListener("click", function (e) {
    if (!editing) return;
    var a = e.target.closest("[data-act]");
    if (a && a.closest(".ed-ui")) { e.preventDefault(); e.stopPropagation(); act(a); return; }
    if (e.target.closest(".ed-pop")) return;
    var ce = e.target.closest('[contenteditable="true"]');
    if (ce) { e.stopPropagation(); if (e.target.closest("a")) e.preventDefault(); return; }
    var tile = e.target.closest(".tile[data-li]");
    if (tile) { e.preventDefault(); e.stopPropagation(); var li = tile.getAttribute("data-li").split(":"); popup(li[0], +li[1]); return; }
    if (e.target.closest("a[href]") && e.target.closest(".contact-item")) e.preventDefault();
  }, true);
  document.addEventListener("keydown", function (e) {
    if (!editing) return;
    if (e.key === "Escape" && $("edPop")) closePopup();
    if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches(".ed-ui [data-act]")) { e.preventDefault(); act(e.target); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); clearTimeout(saveT); save(); }
  }, true);
  window.addEventListener("beforeunload", function (e) { if (pending) { save(); e.preventDefault(); e.returnValue = ""; } });

  /* ---------- accès ---------- */
  function storedKey() { try { return localStorage.getItem("lagriba.cle"); } catch (e) { return null; } }
  window.LagribaEditHook = decorate;
  window.LagribaEditBoot = function () {
    L = window.Lagriba; S = L.S;
    var fab = $("editFab");
    fab.removeAttribute("href"); fab.setAttribute("role", "button"); fab.setAttribute("tabindex", "0");
    fab.addEventListener("click", function (e) { e.preventDefault(); enter(); });
    var q = (location.search.match(/[?&]modifier=([\w-]{20,})/) || [])[1];
    if (q) {
      try { localStorage.setItem("lagriba.cle", q); } catch (e) { /* privé */ }
      history.replaceState(null, "", location.pathname + location.search.replace(/[?&]modifier=[\w-]+/, "").replace(/^&/, "?") + location.hash);
    }
    var k = q || storedKey();
    var wantEdit = q || /[?&]edit=1/.test(location.search);
    if (/[?&]edit=1/.test(location.search)) history.replaceState(null, "", location.pathname + location.search.replace(/[?&]edit=1/, "").replace(/^&/, "?") + location.hash);
    var ok = function () { fab.hidden = false; if (wantEdit) enter(); };
    if (S.mode() !== "serveur") {
      var demo; try { demo = localStorage.getItem("lagriba.admin") === "1"; } catch (e) { /* privé */ }
      if (demo || q) ok();
      return;
    }
    S.auth.status().then(function (st) {
      if (st.connecte) return ok();
      if (k) return S.auth.cle(k).then(ok).catch(function () { if (wantEdit) L.toast(T("expired")); });
    }).catch(function () {});
  };
})();
