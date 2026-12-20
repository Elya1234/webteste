/* Lagrima — administration : tout le contenu du site se modifie ici. */
(function () {
  "use strict";
  var S = window.LagrimaStore, U = S.util, esc = U.esc;
  var $ = function (id) { return document.getElementById(id); };
  var site = null, current = "general", dirty = false, saving = false, setupMode = false;

  var ICO = {
    general: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l9 16H3z"/><path d="M12 21L3 5h18z"/></svg>',
    tirelire: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="9" width="16" height="12" rx="2"/><path d="M6 9l2-4h8l2 4M9 6h6"/><circle cx="12" cy="15" r="2"/></svg>',
    catalogue: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/></svg>',
    infos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
    rib: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18"/></svg>',
    contact: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    reglages: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    up: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 15l6-6 6 6"/></svg>',
    down: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>',
    left: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 6l-6 6 6 6"/></svg>',
    right: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6l6 6-6 6"/></svg>',
    del: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    x: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>',
    swap: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h13l-3-3M20 17H7l3 3"/></svg>'
  };
  var SECTIONS = [
    ["general", "Général"], ["tirelire", "Tirelire & dons"], ["catalogue", "Catalogue"], ["infos", "Informations"],
    ["rib", "RIB"], ["contact", "Contact"], ["reglages", "Sécurité & sauvegarde"]
  ];

  /* ---------- chemins dans les données ---------- */
  function getP(path) { return path.split(".").reduce(function (o, k) { return o == null ? o : o[k]; }, site); }
  function setP(path, v) {
    var ks = path.split("."), o = site;
    for (var i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = v;
  }

  /* ---------- petits gabarits ---------- */
  function field(path, label, o) {
    o = o || {};
    var v = getP(path); v = v == null ? "" : v;
    var attrs = ' data-p="' + path + '"' + (o.num ? ' data-num="1"' : "") + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : "") + (o.dir ? ' dir="' + o.dir + '"' : "");
    var cls = "in" + (o.cls ? " " + o.cls : "");
    var ctrl = o.area
      ? '<textarea class="' + cls + '" rows="' + (o.rows || 4) + '"' + attrs + ">" + esc(v) + "</textarea>"
      : '<input class="' + cls + '" type="' + (o.type || "text") + '" value="' + esc(v) + '"' + attrs + (o.min != null ? ' min="' + o.min + '"' : "") + (o.max != null ? ' max="' + o.max + '"' : "") + ">";
    return '<label class="f"' + (o.wide ? ' style="grid-column:1/-1"' : "") + "><span>" + esc(label) + "</span>" + ctrl + (o.help ? "<small>" + o.help + "</small>" : "") + "</label>";
  }
  function toggle(path, label) {
    return '<label class="switch"><input type="checkbox" data-p="' + path + '" data-bool="1"' + (getP(path) ? " checked" : "") + "><i></i><span>" + esc(label) + "</span></label>";
  }
  function panel(title, desc, body) {
    return '<section class="panel"><h2>' + esc(title) + "</h2>" + (desc ? '<p class="desc">' + desc + "</p>" : "") + body + "</section>";
  }
  function tagList(path, opts) {
    var list = getP(path) || [];
    return '<div class="tags">' + list.map(function (t, i) {
      return '<span class="tag' + (opts.coin ? " coin-tag" : "") + '">' + esc(opts.fmt ? opts.fmt(t) : t) +
        '<button type="button" data-act="tag-del" data-path="' + path + '" data-i="' + i + '" aria-label="Retirer">' + ICO.x + "</button></span>";
    }).join("") + "</div>" +
      '<form class="add-row" data-add="' + path + '"' + (opts.num ? ' data-num="1"' : "") + '><input class="in" placeholder="' + esc(opts.ph) + '"' + (opts.num ? ' inputmode="decimal"' : "") + '><button class="btn" type="submit">Ajouter</button></form>';
  }
  function imagePick(path, label, round, help) {
    return '<div class="f"><span>' + esc(label) + '</span><div class="img-pick"><div class="img-prev' + (round ? " round" : "") + '" data-prev="' + path + '">Aucune</div><div class="btns">' +
      '<label class="btn sm file-btn">Choisir une image<input type="file" accept="image/*" data-img="' + path + '"></label>' +
      (getP(path) ? '<button class="btn sm danger" type="button" data-act="img-clear" data-path="' + path + '">Retirer</button>' : "") +
      "</div></div>" + (help ? "<small>" + help + "</small>" : "") + "</div>";
  }

  /* ---------- pages ---------- */
  var PAGES = {
    general: function () {
      var presets = ["#c9a24b", "#b8860b", "#d4af37", "#a8a9ad", "#8c5a3c", "#3e7cb1"];
      return panel("Identité", "Le nom et les textes qui accueillent les visiteurs.",
        '<div class="grid2">' + field("general.nom", "Nom du site") + field("general.hebreu", "Sous-titre en hébreu", { cls: "he", dir: "rtl" }) +
        field("general.slogan", "Slogan", { wide: true }) + field("general.description", "Présentation courte", { area: true, rows: 3, wide: true }) + "</div>") +
        panel("Images", "Le logo apparaît en haut de la tirelire ; l'image de fond en haut de la partie informations.",
          '<div class="grid2">' + imagePick("general.logo", "Logo", true, "Carré, au moins 200 × 200 px. Sans logo, l'étoile dorée est affichée.") +
          imagePick("general.fond", "Image de fond", false, "Paysage, 1920 × 1080 px conseillé.") + "</div>") +
        panel("Couleur d'accent", "La couleur des détails dorés du site.",
          '<div class="swatches">' + presets.map(function (c) {
            return '<button type="button" class="sw' + (String(site.general.accent).toLowerCase() === c ? " on" : "") + '" style="background:' + c + '" data-act="accent" data-c="' + c + '" aria-label="' + c + '"></button>';
          }).join("") + '<input class="in" type="color" data-p="general.accent" value="' + esc(site.general.accent || "#c9a24b") + '" aria-label="Couleur personnalisée"></div>');
    },

    tirelire: function () {
      return panel("Montants des pièces", "Chaque montant devient une pièce à toucher. Les centimes sont en cuivre, 1 € et 2 € en bimétal, les autres en or.",
        tagList("tirelire.montants", { num: true, coin: true, ph: "Ex. 0,20 ou 36", fmt: function (v) { return U.euro(v); } }) +
        '<div style="margin-top:14px">' + toggle("tirelire.autreMontant", "Proposer « Autre montant »") + "</div>") +
        panel("Motifs de don", "Le donateur choisit un motif ; il est repris dans la référence du virement.",
          tagList("tirelire.motifs", { ph: "Ex. Kiddouch de Chabbat" })) +
        panel("Textes", "",
          '<div class="grid2">' + field("tirelire.titre", "Titre") + field("tirelire.texteBouton", "Texte du bouton") +
          field("tirelire.sousTitre", "Sous-titre", { wide: true }) + field("tirelire.merci", "Message de remerciement", { area: true, rows: 2, wide: true }) + "</div>") +
        panel("Paiement par carte", "Collez le lien de votre page de paiement (Stripe, HelloAsso, PayPal, SumUp, Lydia…). Sans lien, seul le virement est proposé.",
          field("tirelire.lienPaiement", "Lien de paiement", { type: "url", ph: "https://…" }) +
          '<p class="help" style="margin:12px 0 0">Si votre service accepte le montant dans le lien, écrivez <code>{montant}</code> (ex. 12.50) ou <code>{montant_centimes}</code> (ex. 1250) à l\'endroit voulu : il sera remplacé automatiquement. <code>{motif}</code> et <code>{dedicace}</code> fonctionnent aussi.</p>') +
        panel("Déduction fiscale", "Affiche le coût réel du don après réduction d'impôt.",
          '<div class="grid2" style="align-items:end">' + toggle("tirelire.deductionFiscale", "Afficher le coût après déduction") +
          field("tirelire.tauxDeduction", "Taux de réduction (%)", { type: "number", num: true, min: 0, max: 100 }) + "</div>");
    },

    catalogue: function () {
      var c = site.catalogue, medias = c.medias || [], cats = c.categories || [];
      return panel("Ajouter des photos et des vidéos", "Glissez vos fichiers ici, ou touchez pour les choisir. Plusieurs fichiers à la fois, c'est possible.",
        '<label class="drop" id="drop">' + ICO.upload + "<b>Déposer photos et vidéos</b><small>JPG, PNG, WEBP, GIF · MP4, WEBM, MOV</small>" +
        '<input type="file" id="fileIn" multiple accept="image/*,video/*"></label><div class="progress" id="progress"></div>' +
        '<form class="add-row" id="linkForm" style="margin-top:14px"><input class="in" type="url" placeholder="Ou collez un lien YouTube / Vimeo"><button class="btn" type="submit">Ajouter la vidéo</button></form>') +
        panel("Médias (" + medias.length + ")", "Modifiez le titre, le texte et la catégorie. Les flèches changent l'ordre d'affichage.",
          medias.length ? '<div class="media-grid">' + medias.map(function (m, i) {
            var p = "catalogue.medias." + i, ext = U.youtube(m.src) || U.vimeo(m.src);
            return '<div class="media"><div class="media-thumb" data-thumb="' + esc(m.src) + '" data-type="' + m.type + '"></div>' +
              '<div class="media-body" style="position:relative">' +
              '<div style="display:flex;gap:6px;justify-content:space-between;align-items:center">' +
              '<span class="media-badge" style="position:static">' + (!m.src ? "Exemple" : m.type === "video" ? (ext ? "Vidéo en ligne" : "Vidéo") : "Photo") + "</span>" +
              '<span style="display:flex;gap:4px">' +
              '<button class="icon-btn" type="button" data-act="m-move" data-i="' + i + '" data-d="-1" aria-label="Avant"' + (i === 0 ? " disabled" : "") + ">" + ICO.left + "</button>" +
              '<button class="icon-btn" type="button" data-act="m-move" data-i="' + i + '" data-d="1" aria-label="Après"' + (i === medias.length - 1 ? " disabled" : "") + ">" + ICO.right + "</button>" +
              (ext ? "" : '<label class="icon-btn file-btn" title="Remplacer le fichier">' + ICO.swap + '<input type="file" accept="image/*,video/*" data-replace="' + i + '"></label>') +
              '<button class="icon-btn danger" type="button" data-act="m-del" data-i="' + i + '" aria-label="Supprimer">' + ICO.del + "</button></span></div>" +
              '<input class="in" data-p="' + p + '.titre" value="' + esc(m.titre || "") + '" placeholder="Titre">' +
              '<textarea class="in" rows="2" data-p="' + p + '.texte" placeholder="Texte (facultatif)">' + esc(m.texte || "") + "</textarea>" +
              '<select class="in" data-p="' + p + '.categorie"><option value="">Sans catégorie</option>' + cats.map(function (k) {
                return '<option' + (k === m.categorie ? " selected" : "") + ">" + esc(k) + "</option>";
              }).join("") + "</select></div></div>";
          }).join("") + "</div>" : '<p class="desc">Aucun média pour l\'instant.</p>') +
        panel("Catégories", "Les filtres affichés au-dessus du catalogue.", tagList("catalogue.categories", { ph: "Ex. Bar Mitsva" })) +
        panel("Titre de la rubrique", "", '<div class="grid2">' + field("catalogue.titre", "Titre") + field("catalogue.sousTitre", "Sous-titre") + "</div>");
    },

    infos: function () {
      var h = site.infos.horaires || [];
      return panel("Annonce", "Le bandeau sous l'image principale. Laissez vide pour le masquer.", field("infos.annonce", "Texte de l'annonce")) +
        panel("Présentation", "Séparez les paragraphes par une ligne vide.",
          '<div class="grid2">' + field("infos.aProposTitre", "Titre", { wide: true }) + field("infos.aPropos", "Texte", { area: true, rows: 8, wide: true }) + "</div>") +
        panel("Horaires", "Offices, cours, permanences…",
          '<div class="rows">' + h.map(function (r, i) {
            return '<div class="row"><input class="in" data-p="infos.horaires.' + i + '.label" value="' + esc(r.label) + '" placeholder="Libellé">' +
              '<input class="in" data-p="infos.horaires.' + i + '.valeur" value="' + esc(r.valeur) + '" placeholder="Horaire"><span class="tools">' +
              '<button class="icon-btn" type="button" data-act="h-move" data-i="' + i + '" data-d="-1"' + (i === 0 ? " disabled" : "") + ' aria-label="Monter">' + ICO.up + "</button>" +
              '<button class="icon-btn" type="button" data-act="h-move" data-i="' + i + '" data-d="1"' + (i === h.length - 1 ? " disabled" : "") + ' aria-label="Descendre">' + ICO.down + "</button>" +
              '<button class="icon-btn danger" type="button" data-act="h-del" data-i="' + i + '" aria-label="Supprimer">' + ICO.del + "</button></span></div>";
          }).join("") + '</div><button class="btn" type="button" data-act="h-add" style="margin-top:12px">+ Ajouter une ligne</button>');
    },

    rib: function () {
      return '<div class="grid2" style="align-items:start">' +
        panel("Coordonnées bancaires", "Affichées dans la rubrique « Coordonnées bancaires » et dans la fenêtre de virement.",
          '<div class="grid2">' + field("rib.titulaire", "Titulaire du compte", { wide: true }) +
          field("rib.iban", "IBAN", { cls: "mono", wide: true, help: '<span class="check" id="ibanCheck"></span>' }) +
          field("rib.bic", "BIC / SWIFT", { cls: "mono" }) + field("rib.banque", "Banque") +
          field("rib.reference", "Référence à indiquer", { wide: true, help: "Le motif et la dédicace choisis par le donateur s'y ajoutent." }) + "</div>") +
        panel("Aperçu", "", '<div class="rib-prev" id="ribPrev"></div>') + "</div>";
    },

    contact: function () {
      return panel("Contact", "Les informations vides ne sont pas affichées.",
        '<div class="grid2">' + field("contact.adresse", "Adresse", { wide: true }) + field("contact.telephone", "Téléphone", { type: "tel" }) +
        field("contact.email", "E-mail", { type: "email" }) +
        field("contact.carte", "Lien de carte (facultatif)", { type: "url", wide: true, help: "Sans lien, l'adresse ouvre Google Maps." }) + "</div>");
    },

    reglages: function () {
      var srv = S.mode() === "serveur";
      return (srv ? panel("Mot de passe", "Au moins 8 caractères.",
        '<form id="pwForm" class="grid2" style="align-items:end"><label class="f"><span>Mot de passe actuel</span><input class="in" type="password" id="pwOld" autocomplete="current-password" required></label>' +
        '<label class="f"><span>Nouveau mot de passe</span><input class="in" type="password" id="pwNew" autocomplete="new-password" minlength="8" required></label>' +
        '<div><button class="btn dark" type="submit">Changer le mot de passe</button></div></form>') : "") +
        panel("Sauvegarde", "Téléchargez une copie du contenu (textes, montants, RIB, liste des médias) pour la garder ou la remettre plus tard." +
          (srv ? "" : " En mode démonstration, les fichiers envoyés restent dans ce navigateur et ne sont pas inclus."),
          '<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn" type="button" data-act="export">Télécharger la sauvegarde</button>' +
          '<label class="btn file-btn">Restaurer une sauvegarde<input type="file" accept="application/json,.json" id="importIn"></label></div>') +
        panel("Revenir au départ", "Efface toutes les modifications et remet le contenu d'origine. Les fichiers déjà envoyés ne sont pas supprimés.",
          '<button class="btn danger" type="button" data-act="reset">Tout remettre à zéro</button>');
    }
  };

  /* ---------- affichage ---------- */
  function renderNav() {
    $("nav").innerHTML = SECTIONS.map(function (s) {
      return '<button class="nav-btn" type="button" data-sec="' + s[0] + '"' + (s[0] === current ? ' aria-current="true"' : "") + ">" + ICO[s[0]] + s[1] + "</button>";
    }).join("");
  }
  function render(keepScroll) {
    var y = window.scrollY;
    renderNav();
    var title = SECTIONS.filter(function (s) { return s[0] === current; })[0][1];
    $("pageTitle").textContent = title;
    $("sideName").textContent = site.general.nom || "Lagrima";
    var page = $("page");
    page.style.animation = "none"; void page.offsetWidth; page.style.animation = keepScroll ? "none" : "";
    page.innerHTML = PAGES[current]();
    afterRender();
    window.scrollTo(0, keepScroll ? y : 0);
  }
  function afterRender() {
    document.querySelectorAll("[data-prev]").forEach(function (el) {
      var v = getP(el.getAttribute("data-prev"));
      if (!v) return;
      S.resolve(v).then(function (u) { if (u) { el.style.backgroundImage = "url('" + u.replace(/'/g, "%27") + "')"; el.textContent = ""; } });
    });
    document.querySelectorAll("[data-thumb]").forEach(function (el) {
      var src = el.getAttribute("data-thumb"), type = el.getAttribute("data-type"), yt = U.youtube(src);
      if (!src) { el.innerHTML = '<div style="display:grid;place-items:center;height:100%;color:#f3dc9b;font-size:.8rem;font-weight:700;text-align:center;padding:10px">Emplacement vide<br>— remplacez avec ⇄</div>'; return; }
      if (yt) { el.innerHTML = '<img alt="" src="https://i.ytimg.com/vi/' + yt + '/hqdefault.jpg">'; return; }
      if (U.vimeo(src)) { el.innerHTML = '<div style="display:grid;place-items:center;height:100%;color:#f3dc9b;font-weight:800">Vimeo</div>'; return; }
      S.resolve(src).then(function (u) {
        el.innerHTML = type === "video" ? '<video muted playsinline preload="metadata" src="' + esc(u) + '#t=0.5"></video>' : '<img alt="" loading="lazy" src="' + esc(u) + '">';
      });
    });
    if (current === "rib") ribPreview();
    if (current === "catalogue") bindDrop();
  }

  function ibanValid(iban) {
    var s = String(iban || "").replace(/\s/g, "").toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
    var r = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, function (c) { return c.charCodeAt(0) - 55; });
    var m = 0; for (var i = 0; i < r.length; i++) m = (m * 10 + Number(r[i])) % 97;
    return m === 1;
  }
  function ribPreview() {
    var r = site.rib;
    $("ribPrev").innerHTML = '<div><div class="l">' + esc(r.banque || "Banque") + '</div></div><div><div class="l">IBAN</div><div class="v mono">' + esc(r.iban) + "</div></div>" +
      '<div style="display:flex;justify-content:space-between;gap:10px"><div><div class="l">Titulaire</div><div class="v">' + esc(r.titulaire) + '</div></div><div style="text-align:right"><div class="l">BIC</div><div class="v mono">' + esc(r.bic) + "</div></div></div>";
    var ok = ibanValid(r.iban), c = $("ibanCheck");
    c.className = "check " + (ok ? "ok" : "ko");
    c.textContent = r.iban ? (ok ? "✓ IBAN valide" : "⚠ IBAN incorrect : vérifiez les chiffres") : "";
  }

  /* ---------- enregistrement ---------- */
  function setDirty(v) {
    dirty = v;
    var st = $("status");
    st.className = "status" + (v ? " dirty" : "");
    st.textContent = v ? "Modifications non enregistrées" : "Tout est enregistré";
    $("saveBtn").disabled = !v || saving;
  }
  function save(quiet) {
    if (saving) return Promise.resolve();
    saving = true; $("saveBtn").disabled = true; $("saveBtn").textContent = "Enregistrement…";
    return S.save(site).then(function () {
      setDirty(false);
      if (!quiet) toast("Enregistré ✓ Le site est à jour");
    }).catch(function (e) {
      $("status").className = "status err"; $("status").textContent = "Échec de l'enregistrement";
      toast(e.message, true);
      if (e.status === 401) showGate("login", "Votre session a expiré. Reconnectez-vous, vos modifications seront gardées.");
    }).then(function () {
      saving = false; $("saveBtn").textContent = "Enregistrer"; $("saveBtn").disabled = !dirty;
    });
  }

  var toastT;
  function toast(msg, err) {
    var t = $("toast"); t.textContent = msg; t.className = "toast show" + (err ? " err" : "");
    clearTimeout(toastT); toastT = setTimeout(function () { t.className = "toast"; }, 2800);
  }

  /* ---------- téléversements ---------- */
  function uploadFiles(files) {
    var list = Array.prototype.slice.call(files || []);
    if (!list.length) return;
    var prog = $("progress");
    var jobs = list.map(function (file) {
      var row = document.createElement("div"); row.className = "prog";
      row.innerHTML = "<span>" + esc(file.name) + "</span><i></i>";
      prog.appendChild(row);
      var isVid = /^video\//.test(file.type);
      if (!/^(image|video)\//.test(file.type)) { row.classList.add("err"); row.firstChild.textContent = file.name + " : format non accepté"; return Promise.resolve(); }
      return S.upload(file, function (p) { row.style.setProperty("--p", Math.round(p * 100) + "%"); }).then(function (url) {
        site.catalogue.medias = site.catalogue.medias || [];
        site.catalogue.medias.push({
          id: "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: isVid ? "video" : "image", src: url,
          titre: file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").replace(/^\w/, function (c) { return c.toUpperCase(); }),
          texte: "", categorie: (site.catalogue.categories || [])[0] || ""
        });
        row.remove();
      }).catch(function (e) { row.classList.add("err"); row.firstChild.textContent = file.name + " : " + e.message; });
    });
    Promise.all(jobs).then(function () {
      setDirty(true);
      return save(true).then(function () { render(true); toast(list.length > 1 ? list.length + " fichiers ajoutés ✓" : "Fichier ajouté ✓"); });
    });
  }
  function bindDrop() {
    var d = $("drop");
    ["dragenter", "dragover"].forEach(function (ev) { d.addEventListener(ev, function (e) { e.preventDefault(); d.classList.add("over"); }); });
    ["dragleave", "drop"].forEach(function (ev) { d.addEventListener(ev, function (e) { e.preventDefault(); d.classList.remove("over"); }); });
    d.addEventListener("drop", function (e) { uploadFiles(e.dataTransfer.files); });
    $("fileIn").addEventListener("change", function () { uploadFiles(this.files); this.value = ""; });
  }

  /* ---------- événements ---------- */
  function onInput(e) {
    var el = e.target, p = el.getAttribute && el.getAttribute("data-p");
    if (!p) return;
    var v = el.getAttribute("data-bool") ? el.checked : el.value;
    if (el.getAttribute("data-num")) v = v === "" ? 0 : Number(String(v).replace(",", "."));
    setP(p, v);
    setDirty(true);
    if (p === "general.nom") $("sideName").textContent = v || "Lagrima";
    if (p.indexOf("rib.") === 0 && current === "rib") ribPreview();
    if (p === "general.accent") document.querySelectorAll(".sw").forEach(function (s) { s.classList.toggle("on", s.getAttribute("data-c") === v); });
  }

  function move(arr, i, d) { var j = i + d; if (j < 0 || j >= arr.length) return; var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }

  function onClick(e) {
    var nav = e.target.closest("[data-sec]");
    if (nav) { current = nav.getAttribute("data-sec"); $("side").classList.remove("open"); render(); return; }
    var b = e.target.closest("[data-act]"); if (!b) return;
    var a = b.getAttribute("data-act"), i = Number(b.getAttribute("data-i"));
    if (a === "tag-del") { var path = b.getAttribute("data-path"); getP(path).splice(i, 1); setDirty(true); render(true); }
    else if (a === "accent") { site.general.accent = b.getAttribute("data-c"); setDirty(true); render(true); }
    else if (a === "img-clear") {
      var pth = b.getAttribute("data-path"), old = getP(pth);
      setP(pth, pth === "general.fond" ? "" : ""); setDirty(true);
      save(true).then(function () { if (old && old.indexOf("assets/") !== 0) S.removeMedia(old); render(true); });
    }
    else if (a === "m-move") { move(site.catalogue.medias, i, Number(b.getAttribute("data-d"))); setDirty(true); render(true); }
    else if (a === "m-del") {
      var m = site.catalogue.medias[i];
      if (!confirm("Supprimer « " + (m.titre || "ce média") + " » du catalogue ?")) return;
      site.catalogue.medias.splice(i, 1); setDirty(true);
      save(true).then(function () { S.removeMedia(m.src); render(true); toast("Média supprimé"); });
    }
    else if (a === "h-add") { site.infos.horaires = site.infos.horaires || []; site.infos.horaires.push({ label: "", valeur: "" }); setDirty(true); render(true); var ins = document.querySelectorAll(".row .in"); if (ins.length) ins[ins.length - 2].focus(); }
    else if (a === "h-move") { move(site.infos.horaires, i, Number(b.getAttribute("data-d"))); setDirty(true); render(true); }
    else if (a === "h-del") { site.infos.horaires.splice(i, 1); setDirty(true); render(true); }
    else if (a === "export") {
      var blob = new Blob([JSON.stringify(site, null, 2)], { type: "application/json" });
      var link = document.createElement("a"); link.href = URL.createObjectURL(blob);
      link.download = "lagrima-sauvegarde-" + new Date().toISOString().slice(0, 10) + ".json"; link.click();
      setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
    }
    else if (a === "reset") {
      if (!confirm("Remettre tout le contenu d'origine ? Cette action efface vos modifications.")) return;
      S.reset().then(function () { location.reload(); }).catch(function (er) { toast(er.message, true); });
    }
  }

  function onSubmit(e) {
    var f = e.target;
    var addPath = f.getAttribute("data-add");
    if (addPath) {
      e.preventDefault();
      var inp = f.querySelector("input"), raw = inp.value.trim(); if (!raw) return;
      var list = getP(addPath) || [];
      if (f.getAttribute("data-num")) {
        var v = Math.round(parseFloat(raw.replace(/\s|€/g, "").replace(",", ".")) * 100) / 100;
        if (!(v > 0)) { toast("Montant invalide", true); return; }
        if (list.indexOf(v) < 0) list.push(v);
        list.sort(function (x, y) { return x - y; });
      } else if (list.indexOf(raw) < 0) list.push(raw);
      setP(addPath, list); setDirty(true); render(true);
      var again = document.querySelector('[data-add="' + addPath + '"] input'); if (again) again.focus();
      return;
    }
    if (f.id === "linkForm") {
      e.preventDefault();
      var url = f.querySelector("input").value.trim();
      if (!U.youtube(url) && !U.vimeo(url)) { toast("Lien YouTube ou Vimeo non reconnu", true); return; }
      site.catalogue.medias.push({ id: "v" + Date.now().toString(36), type: "video", src: url, titre: "Nouvelle vidéo", texte: "", categorie: (site.catalogue.categories || [])[0] || "" });
      setDirty(true); render(true); toast("Vidéo ajoutée — pensez à lui donner un titre");
      return;
    }
    if (f.id === "pwForm") {
      e.preventDefault();
      S.auth.change($("pwOld").value, $("pwNew").value).then(function () { f.reset(); toast("Mot de passe changé ✓"); }).catch(function (er) { toast(er.message, true); });
    }
  }

  function onChange(e) {
    var el = e.target;
    var imgPath = el.getAttribute && el.getAttribute("data-img");
    if (imgPath && el.files[0]) {
      var old = getP(imgPath);
      toast("Envoi de l'image…");
      S.upload(el.files[0]).then(function (url) {
        setP(imgPath, url); setDirty(true);
        return save(true).then(function () { if (old && old.indexOf("assets/") !== 0) S.removeMedia(old); render(true); toast("Image mise à jour ✓"); });
      }).catch(function (er) { toast(er.message, true); });
      return;
    }
    var rep = el.getAttribute && el.getAttribute("data-replace");
    if (rep != null && el.files[0]) {
      var m = site.catalogue.medias[Number(rep)], prev = m.src, file = el.files[0];
      toast("Envoi du fichier…");
      S.upload(file).then(function (url) {
        m.src = url; m.type = /^video\//.test(file.type) ? "video" : "image"; setDirty(true);
        return save(true).then(function () { if (prev.indexOf("assets/") !== 0) S.removeMedia(prev); render(true); toast("Fichier remplacé ✓"); });
      }).catch(function (er) { toast(er.message, true); });
      return;
    }
    if (el.id === "importIn" && el.files[0]) {
      el.files[0].text().then(function (txt) {
        var d = JSON.parse(txt);
        if (!d || !d.general || !d.tirelire) throw new Error("Ce fichier n'est pas une sauvegarde Lagrima");
        site = d; setDirty(true); render(); toast("Sauvegarde chargée — cliquez sur Enregistrer pour la publier");
      }).catch(function (er) { toast(er.message || "Fichier illisible", true); });
      el.value = "";
    }
    if (el.getAttribute && el.getAttribute("data-p") === "rib.iban") {
      var s = el.value.replace(/\s/g, "").toUpperCase().replace(/(.{4})/g, "$1 ").trim();
      el.value = s; setP("rib.iban", s); ribPreview();
    }
  }

  /* ---------- connexion ---------- */
  function showGate(kind, msg) {
    setupMode = kind === "setup";
    $("gate").hidden = false; $("app").hidden = true;
    $("gatePass2").hidden = !setupMode; $("gatePass2").required = setupMode;
    $("gatePass").autocomplete = setupMode ? "new-password" : "current-password";
    $("gateMsg").textContent = msg || (setupMode ? "Première connexion : choisissez le mot de passe administrateur (8 caractères minimum)." : "Espace administrateur");
    $("gateBtn").textContent = setupMode ? "Créer le mot de passe" : "Se connecter";
    $("gateErr").textContent = "";
    setTimeout(function () { $("gatePass").focus(); }, 50);
  }
  function openApp() {
    $("gate").hidden = true; $("app").hidden = false;
    $("modeInfo").textContent = S.mode() === "serveur"
      ? "Connecté au serveur : les modifications enregistrées sont visibles par tous les visiteurs."
      : "Mode démonstration : les modifications sont gardées dans ce navigateur. Mettez le site sur un hébergement PHP pour les publier.";
    $("logoutBtn").hidden = S.mode() !== "serveur";
    render();
  }

  $("gateForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var p = $("gatePass").value;
    if (setupMode && p !== $("gatePass2").value) { $("gateErr").textContent = "Les deux mots de passe sont différents."; return; }
    $("gateBtn").disabled = true;
    (setupMode ? S.auth.setup(p) : S.auth.login(p)).then(function () {
      $("gatePass").value = ""; $("gatePass2").value = "";
      if (site && dirty) { openApp(); save(); } else openApp();
    }).catch(function (er) { $("gateErr").textContent = er.message; })
      .then(function () { $("gateBtn").disabled = false; });
  });

  document.addEventListener("input", onInput);
  document.addEventListener("click", onClick);
  document.addEventListener("submit", onSubmit);
  document.addEventListener("change", onChange);
  $("saveBtn").addEventListener("click", function () { save(); });
  $("menuBtn").addEventListener("click", function () { $("side").classList.toggle("open"); });
  $("logoutBtn").addEventListener("click", function () {
    if (dirty && !confirm("Des modifications ne sont pas enregistrées. Se déconnecter quand même ?")) return;
    S.auth.logout().then(function () { dirty = false; location.reload(); });
  });
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && !$("app").hidden) { e.preventDefault(); if (dirty) save(); }
  });
  window.addEventListener("beforeunload", function (e) { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

  S.load().then(function (data) {
    site = data;
    return S.auth.status();
  }).then(function (st) {
    if (st.connecte) openApp();
    else showGate(st.configure ? "login" : "setup");
  }).catch(function (e) {
    document.body.innerHTML = '<p style="padding:30px;font-family:sans-serif">Impossible de charger l\'administration : ' + esc(e.message) + "</p>";
  });
})();
