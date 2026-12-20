/* Lagriba — site public trilingue (français, English, עברית) : tirelire, catalogue, RIB, contact. */
(function () {
  "use strict";
  var S = window.LagribaStore, U = S.util, esc = U.esc;
  var $ = function (id) { return document.getElementById(id); };
  var site = null, total = 0, motifIdx = 0, items = [], lbIndex = 0, filter = "*", lang = "fr";
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- textes de l'interface ---------- */
  var I18N = {
    fr: {
      eyebrow: "Tsedaka · צדקה", inBox: "dans la tirelire", amounts: "Montants", other: "Autre montant", otherPh: "Autre montant (€)", dropIn: "Glisser",
      motive: "Motif du don", dedic: "Dédicace", dedicPh: "Dédicace (facultatif) : leilouy nichmat, refoua…", start: "Touchez une pièce pour commencer",
      afterTax: "Soit {x} après déduction fiscale", empty: "Vider la tirelire", secure: "Paiement sécurisé · Reçu fiscal sur demande",
      give: "Donner", bank: "Coordonnées bancaires", contact: "Contact", welcome: "Bienvenue", hours: "Horaires", hoursSoon: "Horaires communiqués prochainement",
      media: "Photos & vidéos", all: "Tout", soon: "Image à venir", emptyCat: "Le catalogue sera bientôt rempli.",
      transfer: "Virement bancaire", ribTitle: "Nos coordonnées bancaires",
      ribSub: "Pour un don par virement, ponctuel ou permanent. Indiquez la référence pour que nous puissions vous remercier et vous adresser votre reçu.",
      ribLabel: "Relevé d'identité bancaire", holder: "Titulaire", ref: "Référence à indiquer", reference: "Référence", amount: "Montant", bankName: "Banque",
      copy: "Copier", copied: "Copié dans le presse-papiers", copyFail: "Copie impossible", copyAll: "Copier toutes les coordonnées",
      findUs: "Nous trouver", address: "Adresse", phone: "Téléphone", email: "E-mail", admin: "Administration", box: "Tirelire",
      yourGift: "Votre don", card: "Carte bancaire", cardSub: "Paiement en ligne sécurisé", transferSub: "Avec notre RIB",
      transferHint: "Faites le virement depuis votre application bancaire, en indiquant la référence ci-dessus.", realCost: "coût réel {x}",
      add: "Ajouter {x}", enterAmount: "Indiquez un montant, par exemple 25", tooHigh: "Montant trop élevé",
      close: "Fermer", prev: "Précédent", next: "Suivant", loadError: "Impossible de charger le site : ", video: "Vidéo"
    },
    en: {
      eyebrow: "Tzedakah · צדקה", inBox: "in the box", amounts: "Amounts", other: "Other amount", otherPh: "Other amount (€)", dropIn: "Drop in",
      motive: "Purpose of the gift", dedic: "Dedication", dedicPh: "Dedication (optional): in memory of, for the healing of…", start: "Tap a coin to begin",
      afterTax: "Only {x} after tax relief", empty: "Empty the box", secure: "Secure payment · Tax receipt on request",
      give: "Give", bank: "Bank details", contact: "Contact", welcome: "Welcome", hours: "Prayer times", hoursSoon: "Times will be announced soon",
      media: "Photos & videos", all: "All", soon: "Image coming soon", emptyCat: "The gallery will be filled soon.",
      transfer: "Bank transfer", ribTitle: "Our bank details",
      ribSub: "For a one-off or standing-order gift by bank transfer. Please add the reference so we can thank you and send your receipt.",
      ribLabel: "Bank account details", holder: "Account holder", ref: "Payment reference", reference: "Reference", amount: "Amount", bankName: "Bank",
      copy: "Copy", copied: "Copied to clipboard", copyFail: "Unable to copy", copyAll: "Copy all details",
      findUs: "Find us", address: "Address", phone: "Phone", email: "Email", admin: "Admin", box: "Box",
      yourGift: "Your gift", card: "Card payment", cardSub: "Secure online payment", transferSub: "Using our bank details",
      transferHint: "Make the transfer from your banking app, quoting the reference above.", realCost: "real cost {x}",
      add: "Add {x}", enterAmount: "Enter an amount, for example 25", tooHigh: "Amount too high",
      close: "Close", prev: "Previous", next: "Next", loadError: "Unable to load the site: ", video: "Video"
    },
    he: {
      eyebrow: "צדקה", inBox: "בקופה", amounts: "סכומים", other: "סכום אחר", otherPh: "סכום אחר (€)", dropIn: "הכנסה",
      motive: "מטרת התרומה", dedic: "הקדשה", dedicPh: "הקדשה (לא חובה): לעילוי נשמת, לרפואת…", start: "געו במטבע כדי להתחיל",
      afterTax: "{x} בלבד לאחר זיכוי מס", empty: "ריקון הקופה", secure: "תשלום מאובטח · קבלה לפי בקשה",
      give: "לתרומה", bank: "פרטי בנק", contact: "צור קשר", welcome: "ברוכים הבאים", hours: "זמני תפילה", hoursSoon: "הזמנים יפורסמו בקרוב",
      media: "תמונות וסרטונים", all: "הכול", soon: "תמונה בקרוב", emptyCat: "הגלריה תתמלא בקרוב.",
      transfer: "העברה בנקאית", ribTitle: "פרטי החשבון שלנו",
      ribSub: "לתרומה בהעברה בנקאית, חד־פעמית או קבועה. נא לציין את האסמכתא כדי שנוכל להודות לכם ולשלוח קבלה.",
      ribLabel: "פרטי חשבון בנק", holder: "שם בעל החשבון", ref: "אסמכתא לציון", reference: "אסמכתא", amount: "סכום", bankName: "בנק",
      copy: "העתקה", copied: "הועתק", copyFail: "ההעתקה נכשלה", copyAll: "העתקת כל הפרטים",
      findUs: "איך מגיעים", address: "כתובת", phone: "טלפון", email: "דוא״ל", admin: "ניהול", box: "קופה",
      yourGift: "התרומה שלך", card: "כרטיס אשראי", cardSub: "תשלום מקוון מאובטח", transferSub: "באמצעות פרטי הבנק שלנו",
      transferHint: "בצעו את ההעברה מאפליקציית הבנק וציינו את האסמכתא שלמעלה.", realCost: "עלות בפועל {x}",
      add: "הוספת {x}", enterAmount: "נא להזין סכום, למשל 25", tooHigh: "הסכום גבוה מדי",
      close: "סגירה", prev: "הקודם", next: "הבא", loadError: "לא ניתן לטעון את האתר: ", video: "סרטון"
    }
  };
  function t(k, x) { var s = (I18N[lang] && I18N[lang][k]) || I18N.fr[k] || k; return x != null ? s.replace("{x}", x) : s; }
  function tr(v) { return U.tr(v, lang); }
  function euro(n) { return U.euro(n, lang); }

  var ICON = {
    play: '<svg width="16" height="16" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>',
    copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
    pin: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    phone: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A18 18 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>',
    mail: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
    star: '<svg class="brand-mark" viewBox="0 0 64 64"><path d="M32 6l22 38H10zM32 58L10 20h44z" fill="none" stroke="#e2c172" stroke-width="2.6" stroke-linejoin="round"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/></svg>'
  };

  function get(path) { return path.split(".").reduce(function (o, k) { return o == null ? o : o[k]; }, site); }

  /* ---------- langue ---------- */
  function pickLang() {
    var q = (location.search.match(/[?&]lang=(fr|en|he)/) || [])[1];
    var saved; try { saved = localStorage.getItem("lagriba.lang"); } catch (e) { /* privé */ }
    var nav = (navigator.language || "").slice(0, 2);
    return q || saved || (I18N[nav] ? nav : (site.general.langueParDefaut || "fr"));
  }
  function setLang(l, animate) {
    if (!I18N[l]) l = "fr";
    var apply = function () {
      lang = l;
      try { localStorage.setItem("lagriba.lang", l); } catch (e) { /* privé */ }
      document.documentElement.lang = l;
      document.documentElement.dir = l === "he" ? "rtl" : "ltr";
      render();
    };
    if (!animate || reduceMotion) { apply(); return; }
    document.body.classList.add("lang-out");
    setTimeout(function () { apply(); document.body.classList.remove("lang-out"); }, 260);
  }

  /* ---------- rendu ---------- */
  function render() {
    document.querySelectorAll("[data-bind]").forEach(function (el) { el.textContent = tr(get(el.getAttribute("data-bind"))); });
    document.querySelectorAll("[data-i18n]").forEach(function (el) { el.textContent = t(el.getAttribute("data-i18n")); });
    document.querySelectorAll("[data-i18n-ph]").forEach(function (el) { el.placeholder = t(el.getAttribute("data-i18n-ph")); });
    document.querySelectorAll("[data-i18n-aria]").forEach(function (el) { el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria"))); });
    document.querySelectorAll("#langSwitch [data-lang]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-lang") === lang)); });
    document.title = tr(site.general.nom) + " — " + tr(site.tirelire.titre);
    $("tirelire").setAttribute("aria-label", tr(site.tirelire.titre));
    $("year").textContent = new Date().getFullYear();
    applyAccent(site.general.accent);

    S.resolve(site.general.fond).then(function (u) { $("heroBg").style.backgroundImage = u ? "url('" + u.replace(/'/g, "%27") + "')" : ""; });
    if (site.general.logo) S.resolve(site.general.logo).then(function (u) { $("brandLogo").innerHTML = '<img class="brand-logo" alt="" src="' + esc(u) + '">'; });
    else $("brandLogo").innerHTML = ICON.star;

    $("ribbon").hidden = !tr(site.infos.annonce);
    renderCoins(); renderMotifs(); renderAbout(); renderGallery(); renderRib(); renderContact(); updateTotal(false);
  }

  function applyAccent(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex || "")) return;
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    var mix = function (to, k) { return "rgb(" + [r, g, b].map(function (c) { return Math.round(c + (to - c) * k); }).join(",") + ")"; };
    var root = document.documentElement.style;
    root.setProperty("--gold", hex); root.setProperty("--gold-hi", mix(255, .55)); root.setProperty("--gold-lo", mix(0, .3));
  }

  function renderCoins() {
    $("coins").innerHTML = (site.tirelire.montants || []).map(function (v) {
      v = Number(v); if (!(v > 0)) return "";
      var cls = v < 1 ? "cent" : v <= 2 ? "bi" : "big";
      var label = v < 1 ? Math.round(v * 100) + "<sup>c</sup>" : (v % 1 ? v.toFixed(2).replace(".", lang === "fr" ? "," : ".") : v) + "<sup>€</sup>";
      return '<button class="coin ' + cls + '" type="button" data-v="' + v + '" aria-label="' + esc(t("add", euro(v))) + '"><span>' + label + "</span></button>";
    }).join("");
    $("customForm").hidden = site.tirelire.autreMontant === false;
  }

  function motifs() { return site.tirelire.motifs || []; }
  function motifLabel() { return tr(motifs()[motifIdx]); }
  function renderMotifs() {
    if (motifIdx >= motifs().length) motifIdx = 0;
    $("motifs").innerHTML = motifs().map(function (m, i) {
      return '<button type="button" class="chip" aria-pressed="' + (i === motifIdx) + '" data-m="' + i + '">' + esc(tr(m)) + "</button>";
    }).join("");
  }

  function renderAbout() {
    $("aboutText").innerHTML = String(tr(site.infos.aPropos)).split(/\n\s*\n/).filter(Boolean)
      .map(function (p) { return "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>"; }).join("");
    var h = site.infos.horaires || [];
    $("hours").innerHTML = h.length ? h.map(function (r) { return "<li><span>" + esc(tr(r.label)) + "</span><b>" + esc(tr(r.valeur)) + "</b></li>"; }).join("")
      : "<li><span>" + esc(t("hoursSoon")) + "</span></li>";
  }

  /* ---------- catalogue ---------- */
  function catName(id) {
    var c = (site.catalogue.categories || []).filter(function (k) { return k.id === id; })[0];
    return c ? tr(c.nom) : "";
  }
  function renderGallery() {
    var all = site.catalogue.medias || [];
    var cats = (site.catalogue.categories || []).filter(function (c) { return all.some(function (m) { return m.categorie === c.id; }); });
    if (filter !== "*" && !cats.some(function (c) { return c.id === filter; })) filter = "*";
    $("filters").innerHTML = cats.length > 1 ? ['<button class="filter" type="button" aria-pressed="' + (filter === "*") + '" data-f="*">' + esc(t("all")) + "</button>"].concat(cats.map(function (c) {
      return '<button class="filter" type="button" aria-pressed="' + (c.id === filter) + '" data-f="' + esc(c.id) + '">' + esc(tr(c.nom)) + "</button>";
    })).join("") : "";
    items = all.filter(function (m) { return filter === "*" || m.categorie === filter; });
    var g = $("gallery");
    if (!items.length) { g.innerHTML = '<div class="empty">' + esc(t("emptyCat")) + "</div>"; return; }
    g.innerHTML = items.map(function (m, i) {
      var cat = catName(m.categorie), text = tr(m.texte);
      return '<button class="tile" type="button" data-i="' + i + '" aria-label="' + esc(tr(m.titre) || t("video")) + '">' +
        '<span class="tile-media" data-src="' + esc(m.src) + '" data-type="' + esc(m.type) + '"></span>' +
        (m.type === "video" ? '<span class="play">' + ICON.play + "</span>" : "") +
        '<span class="tile-cap">' + (cat ? '<span class="tile-cat">' + esc(cat) + "</span>" : "") +
        '<span class="tile-title">' + esc(tr(m.titre)) + "</span>" +
        (text ? '<span class="tile-text">' + esc(text) + "</span>" : "") + "</span></button>";
    }).join("");
    g.querySelectorAll(".tile-media").forEach(fillThumb);
    observe(g.querySelectorAll(".tile"));
  }

  function fillThumb(el) {
    var src = el.getAttribute("data-src"), type = el.getAttribute("data-type");
    if (!src) { el.outerHTML = '<span class="ph">' + ICON.image + esc(t("soon")) + "</span>"; return; }
    var yt = U.youtube(src), vm = U.vimeo(src);
    if (type === "video" && yt) { el.outerHTML = '<img class="yt-thumb" loading="lazy" alt="" src="https://i.ytimg.com/vi/' + yt + '/hqdefault.jpg">'; return; }
    if (type === "video" && vm) { el.outerHTML = '<span class="ph">' + ICON.play + "Vimeo</span>"; return; }
    S.resolve(src).then(function (u) {
      if (!el.parentNode) return;
      el.outerHTML = type === "video" ? '<video muted playsinline preload="metadata" src="' + esc(u) + '#t=0.5"></video>' : '<img loading="lazy" alt="" src="' + esc(u) + '">';
    });
  }

  function openLightbox(i) {
    lbIndex = (i + items.length) % items.length;
    var m = items[lbIndex], box = $("lbMedia"), lb = $("lightbox");
    var cap = '<div class="lb-cap"><b>' + esc(tr(m.titre)) + "</b>" + (tr(m.texte) ? "<span>" + esc(tr(m.texte)) + "</span>" : "") + "</div>";
    if (!m.src) {
      if (!lb.classList.contains("open")) return;
      box.innerHTML = '<div class="lb-empty">' + ICON.image + "<span>" + esc(t("soon")) + "</span></div>" + cap;
    } else {
      var yt = U.youtube(m.src), vm = U.vimeo(m.src);
      if (m.type === "video" && yt) box.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + yt + '?autoplay=1&rel=0&hl=' + lang + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="' + esc(t("video")) + '"></iframe>' + cap;
      else if (m.type === "video" && vm) box.innerHTML = '<iframe src="https://player.vimeo.com/video/' + vm + '?autoplay=1" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="' + esc(t("video")) + '"></iframe>' + cap;
      else S.resolve(m.src).then(function (u) {
        box.innerHTML = (m.type === "video" ? '<video controls autoplay playsinline src="' + esc(u) + '"></video>' : '<img alt="' + esc(tr(m.titre)) + '" src="' + esc(u) + '">') + cap;
      });
    }
    var many = items.length > 1;
    document.querySelector(".lb-prev").hidden = !many; document.querySelector(".lb-next").hidden = !many;
    lb.classList.add("open"); document.body.style.overflow = "hidden";
  }
  function closeLightbox() { $("lightbox").classList.remove("open"); $("lbMedia").innerHTML = ""; document.body.style.overflow = ""; }

  /* ---------- RIB & contact ---------- */
  function ribRow(k, v, mono) {
    if (!v) return "";
    return '<div class="rib-row"><div><div class="k">' + esc(k) + '</div><div class="v' + (mono ? ' mono" dir="ltr' : "") + '">' + esc(v) + "</div></div>" +
      '<button class="copy" type="button" data-copy="' + esc(v) + '">' + ICON.copy + esc(t("copy")) + "</button></div>";
  }
  function renderRib() {
    var r = site.rib;
    $("ribRows").innerHTML = ribRow(t("holder"), r.titulaire) + ribRow("IBAN", r.iban, true) + ribRow("BIC", r.bic, true) +
      ribRow(t("ref"), r.reference) + '<button class="btn-dark" type="button" id="copyAll">' + ICON.copy + " " + esc(t("copyAll")) + "</button>";
  }
  function renderContact() {
    var c = site.contact, out = "";
    if (c.adresse) {
      var map = c.carte || ("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(c.adresse));
      out += '<a class="card contact-item" href="' + esc(map) + '" target="_blank" rel="noopener"><span class="contact-ico">' + ICON.pin + '</span><span><span class="k">' + esc(t("address")) + '</span><span class="v">' + esc(c.adresse) + "</span></span></a>";
    }
    if (c.telephone) out += '<a class="card contact-item" href="tel:' + esc(c.telephone.replace(/[^\d+]/g, "")) + '"><span class="contact-ico">' + ICON.phone + '</span><span><span class="k">' + esc(t("phone")) + '</span><span class="v" dir="ltr">' + esc(c.telephone) + "</span></span></a>";
    if (c.email) out += '<a class="card contact-item" href="mailto:' + esc(c.email) + '"><span class="contact-ico">' + ICON.mail + '</span><span><span class="k">' + esc(t("email")) + '</span><span class="v" dir="ltr">' + esc(c.email) + "</span></span></a>";
    $("contactGrid").innerHTML = out;
    $("contact").hidden = !out;
  }

  /* ---------- tirelire ---------- */
  var audio = null;
  function clink(v) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      var now = audio.currentTime, base = v < 1 ? 3200 : v <= 2 ? 2600 : 2100;
      [1, 1.5, 2.76].forEach(function (k, i) {
        var o = audio.createOscillator(), g = audio.createGain();
        o.type = "sine"; o.frequency.value = base * k;
        g.gain.setValueAtTime(0, now + i * .012);
        g.gain.linearRampToValueAtTime(.07 / (i + 1), now + i * .012 + .004);
        g.gain.exponentialRampToValueAtTime(.0001, now + .5 - i * .1);
        o.connect(g).connect(audio.destination); o.start(now); o.stop(now + .55);
      });
    } catch (e) { /* pas de son */ }
  }

  function dropCoin(v, from) {
    var slot = $("slot").getBoundingClientRect(), a = from.getBoundingClientRect();
    if (reduceMotion || !a.width || slot.bottom < 0 || slot.top > innerHeight) { addAmount(v); bump(); return; }
    var c = from.cloneNode(true);
    c.removeAttribute("data-v"); c.setAttribute("aria-hidden", "true"); c.tabIndex = -1;
    Object.assign(c.style, { position: "fixed", left: a.left + "px", top: a.top + "px", margin: 0, zIndex: 80, pointerEvents: "none" });
    document.body.appendChild(c);
    var dx = slot.left + slot.width / 2 - (a.left + a.width / 2), dy = slot.top - (a.top + a.height / 2);
    c.animate([
      { transform: "translate(0,0) rotateY(0) scale(1)" },
      { transform: "translate(" + dx * .55 + "px," + (dy - 90) + "px) rotateY(180deg) scale(1.05)", offset: .55 },
      { transform: "translate(" + dx + "px," + (dy - 8) + "px) rotateY(80deg) scale(.6,.7)", offset: .85 },
      { transform: "translate(" + dx + "px," + (dy + 14) + "px) rotateY(90deg) scale(.4,.6)", opacity: 0 }
    ], { duration: 820, easing: "cubic-bezier(.45,.05,.4,1)" }).onfinish = function () { c.remove(); addAmount(v); bump(); };
  }

  function bump() {
    var box = $("box");
    box.classList.remove("bump"); void box.getBoundingClientRect(); box.classList.add("bump");
    if (reduceMotion) return;
    var stage = $("boxStage"), s = $("slot").getBoundingClientRect(), st = stage.getBoundingClientRect();
    for (var i = 0; i < 9; i++) {
      var p = document.createElement("span"); p.className = "sparkle";
      p.style.left = (s.left - st.left + s.width / 2) + "px"; p.style.top = (s.top - st.top) + "px";
      stage.appendChild(p);
      var ang = Math.PI + Math.random() * Math.PI, d = 30 + Math.random() * 50;
      p.animate([{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: "translate(" + Math.cos(ang) * d + "px," + Math.sin(ang) * d + "px) scale(0)", opacity: 0 }],
        { duration: 600 + Math.random() * 400, easing: "cubic-bezier(.2,.8,.3,1)" }).onfinish = (function (el) { return function () { el.remove(); }; })(p);
    }
  }

  function addAmount(v) { total = Math.round((total + v) * 100) / 100; clink(v); updateTotal(true); }

  function realCost() { return total * (1 - (Number(site.tirelire.tauxDeduction) || 0) / 100); }
  var shown = 0, raf = 0;
  function updateTotal(animate) {
    var tl = site.tirelire, btn = $("donateBtn");
    btn.disabled = total <= 0;
    btn.textContent = total > 0 ? tr(tl.texteBouton) + " · " + euro(total) : t("start");
    $("resetBtn").hidden = total <= 0;
    $("taxNote").textContent = total > 0 && tl.deductionFiscale ? t("afterTax", euro(realCost())) : "";
    $("mbTotal").textContent = euro(total);
    try { sessionStorage.setItem("lagriba.total", String(total)); } catch (e) { /* privé */ }
    cancelAnimationFrame(raf);
    if (!animate || reduceMotion) { shown = total; $("boxTotal").textContent = euro(shown); return; }
    var from = shown, start = performance.now();
    (function step(now) {
      var k = Math.min(1, (now - start) / 500); k = 1 - Math.pow(1 - k, 3);
      shown = from + (total - from) * k;
      $("boxTotal").textContent = euro(Math.round(shown * 100) / 100);
      if (k < 1) raf = requestAnimationFrame(step);
    })(start);
  }

  function parseAmount(s) {
    var v = parseFloat(String(s == null ? "" : s).replace(/\s|€/g, "").replace(",", "."));
    return isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0;
  }

  /* ---------- fenêtre de don ---------- */
  function dedicace() { return $("dedicace").value.trim(); }
  function payUrl() {
    var u = site.tirelire.lienPaiement || "";
    return u ? u.replace(/\{montant\}/g, total.toFixed(2)).replace(/\{montant_centimes\}/g, String(Math.round(total * 100)))
      .replace(/\{motif\}/g, encodeURIComponent(motifLabel())).replace(/\{dedicace\}/g, encodeURIComponent(dedicace()))
      .replace(/\{langue\}/g, lang) : "";
  }
  function reference() { return [site.rib.reference, motifLabel(), dedicace()].filter(Boolean).join(" – ").slice(0, 140); }
  function openDon() {
    if (total <= 0) return;
    var tl = site.tirelire;
    $("sheetAmount").textContent = euro(total);
    $("sheetNote").textContent = [motifLabel(), dedicace(), tl.deductionFiscale ? t("realCost", euro(realCost())) : ""].filter(Boolean).join(" · ");
    var url = payUrl(), card = $("optCard");
    card.hidden = !url; if (url) card.href = url;
    var r = site.rib, tb = $("transferBox");
    tb.innerHTML = ribRow(t("amount"), euro(total)) + ribRow(t("holder"), r.titulaire) + ribRow("IBAN", r.iban, true) + ribRow("BIC", r.bic, true) +
      ribRow(t("reference"), reference()) + '<p class="hint">' + esc(t("transferHint")) + "</p>";
    tb.classList.toggle("show", !url);
    $("thanks").textContent = "";
    $("donModal").classList.add("open"); document.body.style.overflow = "hidden";
    setTimeout(function () { (url ? card : $("optTransfer")).focus(); }, 60);
  }
  function closeDon() { $("donModal").classList.remove("open"); document.body.style.overflow = ""; }

  /* ---------- divers ---------- */
  var toastT = 0;
  function toast(msg) { var el = $("toast"); el.textContent = msg; el.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove("show"); }, 2200); }
  function copy(text, btn) {
    var done = function () { toast(t("copied")); if (btn) { btn.classList.add("ok"); setTimeout(function () { btn.classList.remove("ok"); }, 1400); } };
    var fallback = function () {
      var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { toast(t("copyFail")); } ta.remove();
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  }

  var io = "IntersectionObserver" in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { rootMargin: "0px 0px -8% 0px" }) : null;
  function observe(list) {
    Array.prototype.forEach.call(list, function (el, i) {
      if (!io) { el.classList.add("in"); return; }
      if (el.classList.contains("tile")) el.style.transitionDelay = (i % 6) * 70 + "ms";
      io.observe(el);
    });
  }

  function bind() {
    $("langSwitch").addEventListener("click", function (e) { var b = e.target.closest("[data-lang]"); if (b && b.getAttribute("data-lang") !== lang) setLang(b.getAttribute("data-lang"), true); });
    $("coins").addEventListener("click", function (e) { var b = e.target.closest(".coin"); if (b) dropCoin(Number(b.getAttribute("data-v")), b); });
    $("customForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var v = parseAmount($("customAmount").value);
      if (!v) { toast(t("enterAmount")); return; }
      if (v > 100000) { toast(t("tooHigh")); return; }
      $("customAmount").value = ""; dropCoin(v, document.querySelector(".coin.big") || $("donateBtn"));
    });
    $("motifs").addEventListener("click", function (e) {
      var b = e.target.closest(".chip"); if (!b) return;
      motifIdx = Number(b.getAttribute("data-m"));
      $("motifs").querySelectorAll(".chip").forEach(function (c) { c.setAttribute("aria-pressed", String(c === b)); });
    });
    $("resetBtn").addEventListener("click", function () { total = 0; updateTotal(true); });
    $("donateBtn").addEventListener("click", openDon);
    $("mbBtn").addEventListener("click", function () { if (total > 0) openDon(); else $("tirelire").scrollIntoView({ behavior: "smooth" }); });
    $("ctaDon").addEventListener("click", function (e) {
      if (innerWidth > 900) { e.preventDefault(); var c = document.querySelector(".coin"); if (c) { c.focus(); bump(); } }
    });
    $("donModal").addEventListener("click", function (e) { if (e.target.closest("[data-close]")) closeDon(); });
    $("optTransfer").addEventListener("click", function () { $("transferBox").classList.toggle("show"); });
    $("optCard").addEventListener("click", function () { $("thanks").textContent = tr(site.tirelire.merci); });
    $("filters").addEventListener("click", function (e) { var b = e.target.closest(".filter"); if (b) { filter = b.getAttribute("data-f"); renderGallery(); } });
    $("gallery").addEventListener("click", function (e) {
      var tile = e.target.closest(".tile"); if (!tile) return;
      var i = Number(tile.getAttribute("data-i"));
      if (!items[i].src) { tile.classList.remove("nudge"); void tile.offsetWidth; tile.classList.add("nudge"); return; }
      openLightbox(i);
    });
    $("lightbox").addEventListener("click", function (e) {
      var b = e.target.closest("[data-lb]"), a = b && b.getAttribute("data-lb");
      if (a === "close" || e.target === $("lightbox")) closeLightbox();
      else if (a === "prev") openLightbox(lbIndex - 1);
      else if (a === "next") openLightbox(lbIndex + 1);
    });
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-copy]"); if (b) copy(b.getAttribute("data-copy"), b);
      var all = e.target.closest("#copyAll");
      if (all) {
        var r = site.rib;
        copy([t("holder") + " : " + r.titulaire, "IBAN : " + r.iban, "BIC : " + r.bic, r.banque ? t("bankName") + " : " + r.banque : "", r.reference ? t("reference") + " : " + r.reference : ""].filter(Boolean).join("\n"), all);
      }
    });
    document.addEventListener("keydown", function (e) {
      if ($("lightbox").classList.contains("open")) {
        var rtl = lang === "he";
        if (e.key === "Escape") closeLightbox();
        if (e.key === "ArrowLeft") openLightbox(lbIndex + (rtl ? 1 : -1));
        if (e.key === "ArrowRight") openLightbox(lbIndex + (rtl ? -1 : 1));
      } else if (e.key === "Escape" && $("donModal").classList.contains("open")) closeDon();
    });
    var card = $("bankCard");
    if (!reduceMotion && matchMedia("(hover: hover)").matches) {
      card.addEventListener("mousemove", function (e) {
        var r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        card.style.transform = "perspective(900px) rotateY(" + x * 10 + "deg) rotateX(" + -y * 10 + "deg)";
      });
      card.addEventListener("mouseleave", function () { card.style.transform = ""; });
    }
    if (io) new IntersectionObserver(function (es) { $("mobileBar").classList.toggle("show", !es[0].isIntersecting); }).observe($("donateBtn"));
  }

  S.load().then(function (data) {
    site = data;
    total = parseAmount((function () { try { return sessionStorage.getItem("lagriba.total"); } catch (e) { return ""; } })());
    setLang(pickLang(), false);
    bind();
    observe(document.querySelectorAll(".reveal"));
  }).catch(function (e) {
    document.body.insertAdjacentHTML("afterbegin", '<p style="padding:20px;color:#900">' + esc(t("loadError") + e.message) + "</p>");
  }).then(function () { setTimeout(function () { $("loader").classList.add("done"); }, 250); });
})();
