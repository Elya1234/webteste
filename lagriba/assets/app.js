/* Lagriba — site public trilingue (français, English, עברית) : tirelire, catalogue, RIB, contact. */
(function () {
  "use strict";
  var S = window.LagribaStore, U = S.util, esc = U.esc;
  var $ = function (id) { return document.getElementById(id); };
  var ext = null, prevTotal = 0; /* don venant de la tirelire quotidienne */
  var site = null, total = 0, motifIdx = 0, items = [], lbIndex = 0, galleryItems = [], filter = "*", lang = "fr", projId = "", btype = 0;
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
      mainFilm: "Film principal", ghProject: "La Ghriba à Jérusalem", waWrite: "Écrire à {x} sur WhatsApp", ghAllodons: "Don en ligne · AlloDons (€)", ghBankTitle: "Virement en Israël", branch: "Agence", account: "Compte", ghNav: "Safed · Jérusalem",
      copy: "Copier", copied: "Copié dans le presse-papiers", copyFail: "Copie impossible", copyAll: "Copier toutes les coordonnées",
      findUs: "Nous trouver", address: "Adresse", phone: "Téléphone", email: "E-mail", admin: "Administration", box: "Tirelire",
      yourGift: "Votre don", card: "Carte bancaire", cardSub: "Paiement en ligne sécurisé", transferSub: "Avec notre RIB",
      transferHint: "Faites le virement depuis votre application bancaire, en indiquant la référence ci-dessus.", realCost: "coût réel {x}",
      add: "Ajouter {x}", enterAmount: "Indiquez un montant, par exemple 25", tooHigh: "Montant trop élevé",
      close: "Fermer", prev: "Précédent", next: "Suivant", loadError: "Impossible de charger le site : ", video: "Vidéo",
      forCause: "Mon don pour", removeCause: "Retirer ce projet", giveHelp: "Donner · Aider", support: "Je soutiens", collected: "{x} collectés", goalOf: "sur {x}",
      berachaEyebrow: "Bénédiction · ברכה", bName: "Prénom(s)", bNamePh: "Ex. David ben Sarah", bMother: "Fils / fille de (prénom de la mère)", bMotherPh: "Ex. Sarah",
      bType: "Votre demande", bMsg: "Message (facultatif)", bMsgPh: "Quelques mots pour les Rabbanim…", bCall: "Je souhaite être rappelé(e) par téléphone",
      bConsent: "J'accepte que ces informations soient transmises aux Rabbanim de l'institution.", bSend: "Envoyer ma demande", bAgain: "Faire une autre demande",
      bNameReq: "Indiquez au moins un prénom.", bPhoneReq: "Indiquez votre numéro pour être rappelé(e).", bConsentReq: "Merci de cocher l'accord de transmission.", bSending: "Envoi…",
      orCard: "ou par carte bancaire", wantReceipt: "Je souhaite un reçu fiscal (Cerfa)", fullName: "Nom et prénom", postalAddress: "Adresse postale complète",
      secureStripe: "Paiement sécurisé et crypté · Apple Pay · Google Pay · Carte", pay: "Payer {x}", paying: "Paiement en cours…", payMin: "Paiement par carte à partir de {x} — ou par virement ci-dessous.",
      receiptReq: "Pour le reçu fiscal, indiquez votre nom, votre e-mail et votre adresse.", paidTitle: "Merci pour votre don !", paidReceipt: "Votre reçu fiscal vous sera adressé par e-mail.",
      allo: "Allodons", alloSub: "Don en ligne avec reçu Cerfa automatique", otherPay: "Autre moyen de paiement", instant: "Virement instantané",
      qrHint: "Scannez ce code avec l'application de votre banque : le virement est pré-rempli. Choisissez « virement instantané » pour qu'il arrive en quelques secondes.",
      editSite: "Modifier le site", payFail: "Le paiement n'a pas abouti."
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
      mainFilm: "Main film", ghProject: "La Ghriba in Jerusalem", waWrite: "Message {x} on WhatsApp", ghAllodons: "Give online · AlloDons (€)", ghBankTitle: "Transfer in Israel", branch: "Branch", account: "Account", ghNav: "Safed · Jerusalem",
      copy: "Copy", copied: "Copied to clipboard", copyFail: "Unable to copy", copyAll: "Copy all details",
      findUs: "Find us", address: "Address", phone: "Phone", email: "Email", admin: "Admin", box: "Box",
      yourGift: "Your gift", card: "Card payment", cardSub: "Secure online payment", transferSub: "Using our bank details",
      transferHint: "Make the transfer from your banking app, quoting the reference above.", realCost: "real cost {x}",
      add: "Add {x}", enterAmount: "Enter an amount, for example 25", tooHigh: "Amount too high",
      close: "Close", prev: "Previous", next: "Next", loadError: "Unable to load the site: ", video: "Video",
      forCause: "My gift for", removeCause: "Remove this project", giveHelp: "Give · Help", support: "Support this", collected: "{x} raised", goalOf: "of {x}",
      berachaEyebrow: "Blessing · ברכה", bName: "First name(s)", bNamePh: "e.g. David ben Sarah", bMother: "Son / daughter of (mother's name)", bMotherPh: "e.g. Sarah",
      bType: "Your request", bMsg: "Message (optional)", bMsgPh: "A few words for the Rabbis…", bCall: "I would like to be called back",
      bConsent: "I agree that this information is passed on to the institution's Rabbis.", bSend: "Send my request", bAgain: "Make another request",
      bNameReq: "Please enter at least one first name.", bPhoneReq: "Please enter your phone number to be called back.", bConsentReq: "Please tick the consent box.", bSending: "Sending…",
      orCard: "or by card", wantReceipt: "I would like a tax receipt (Cerfa)", fullName: "Full name", postalAddress: "Full postal address",
      secureStripe: "Secure, encrypted payment · Apple Pay · Google Pay · Card", pay: "Pay {x}", paying: "Processing…", payMin: "Card payments start at {x} — or use a bank transfer below.",
      receiptReq: "For the tax receipt, please enter your name, email and address.", paidTitle: "Thank you for your gift!", paidReceipt: "Your tax receipt will be sent to you by email.",
      allo: "Allodons", alloSub: "Online gift with an automatic Cerfa receipt", otherPay: "Other payment method", instant: "Instant transfer",
      qrHint: "Scan this code with your banking app: the transfer is pre-filled. Choose “instant transfer” so it arrives within seconds.",
      editSite: "Edit the site", payFail: "The payment did not go through."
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
      mainFilm: "הסרט המרכזי", ghProject: "אלגריבה ירושלים", waWrite: "כתבו ל{x} בוואטסאפ", ghAllodons: "תרומה מקוונת · AlloDons (€)", ghBankTitle: "העברה בנקאית בישראל", branch: "סניף", account: "חשבון", ghNav: "צפת · ירושלים",
      copy: "העתקה", copied: "הועתק", copyFail: "ההעתקה נכשלה", copyAll: "העתקת כל הפרטים",
      findUs: "איך מגיעים", address: "כתובת", phone: "טלפון", email: "דוא״ל", admin: "ניהול", box: "קופה",
      yourGift: "התרומה שלך", card: "כרטיס אשראי", cardSub: "תשלום מקוון מאובטח", transferSub: "באמצעות פרטי הבנק שלנו",
      transferHint: "בצעו את ההעברה מאפליקציית הבנק וציינו את האסמכתא שלמעלה.", realCost: "עלות בפועל {x}",
      add: "הוספת {x}", enterAmount: "נא להזין סכום, למשל 25", tooHigh: "הסכום גבוה מדי",
      close: "סגירה", prev: "הקודם", next: "הבא", loadError: "לא ניתן לטעון את האתר: ", video: "סרטון",
      forCause: "התרומה שלי עבור", removeCause: "הסרת הפרויקט", giveHelp: "לתרום · לעזור", support: "אני תומך", collected: "נאספו {x}", goalOf: "מתוך {x}",
      berachaEyebrow: "ברכה", bName: "שם (שמות)", bNamePh: "למשל דוד בן שרה", bMother: "בן / בת (שם האם)", bMotherPh: "למשל שרה",
      bType: "הבקשה שלך", bMsg: "הודעה (לא חובה)", bMsgPh: "כמה מילים לרבנים…", bCall: "אבקש שיחזרו אליי בטלפון",
      bConsent: "אני מסכים/ה שהפרטים יימסרו לרבני המוסד.", bSend: "שליחת הבקשה", bAgain: "בקשה נוספת",
      bNameReq: "נא לציין לפחות שם אחד.", bPhoneReq: "נא לציין מספר טלפון כדי שנחזור אליך.", bConsentReq: "נא לסמן את ההסכמה.", bSending: "שולח…",
      orCard: "או בכרטיס אשראי", wantReceipt: "אבקש קבלה לצורכי מס (Cerfa)", fullName: "שם מלא", postalAddress: "כתובת מלאה",
      secureStripe: "תשלום מאובטח ומוצפן · Apple Pay · Google Pay · כרטיס", pay: "תשלום {x}", paying: "מעבד…", payMin: "תשלום בכרטיס החל מ־{x} — או בהעברה בנקאית למטה.",
      receiptReq: "לקבלה נא לציין שם, דוא״ל וכתובת.", paidTitle: "תודה על תרומתך!", paidReceipt: "הקבלה תישלח אליך בדוא״ל.",
      allo: "Allodons", alloSub: "תרומה מקוונת עם קבלה אוטומטית", otherPay: "אמצעי תשלום אחר", instant: "העברה מיידית",
      qrHint: "סרקו את הקוד באפליקציית הבנק: ההעברה ממולאת מראש. בחרו „העברה מיידית” כדי שתגיע תוך שניות.",
      editSite: "עריכת האתר", payFail: "התשלום לא הושלם."
    }
  };
  function t(k, x) { var s = (I18N[lang] && I18N[lang][k]) || I18N.fr[k] || k; return x != null ? s.replace("{x}", x) : s; }
  function tr(v) { return U.tr(v, lang); }
  function euro(n) { return U.euro(n, lang); }

  var ICON = {
    chat: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-12.6 7.3L3 20.5l1.8-5.2A8.5 8.5 0 1 1 21 11.5z"/></svg>',
    play: '<svg width="16" height="16" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>',
    copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
    pin: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    phone: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A18 18 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>',
    mail: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
    star: '<svg class="brand-mark" viewBox="0 0 64 64"><path d="M32 6l22 38H10zM32 58L10 20h44z" fill="none" stroke="#e2c172" stroke-width="2.6" stroke-linejoin="round"/></svg>',
    heart: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z"/></svg>',
    check: '<svg width="58" height="58" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><path d="M7 12.5l3.2 3L17 9"/></svg>',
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
    if (site.general.logo) S.resolve(site.general.logo).then(function (u) { $("brandLogo").innerHTML = '<span class="brand-logo"><img alt="" src="' + esc(u) + '"></span>'; });
    else $("brandLogo").innerHTML = ICON.star;

    $("ribbon").hidden = !tr(site.infos.annonce);
    renderCoins(); renderMotifs(); renderProjects(); renderCause(); renderBeracha(); renderAbout(); renderGhriba(); renderGallery(); renderRib(); renderContact(); renderStructure(); updateTotal(false);
    if (E()) $("ribbon").hidden = false;
    if (window.LagribaDaily) window.LagribaDaily.render();
    hook();
  }
  function E() { return !!window.LagribaEditing; }
  function hook() { if (window.LagribaEditHook) window.LagribaEditHook(); }

  function applyAccent(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex || "")) return;
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    var mix = function (to, k) { return "rgb(" + [r, g, b].map(function (c) { return Math.round(c + (to - c) * k); }).join(",") + ")"; };
    var root = document.documentElement.style;
    root.setProperty("--gold", hex); root.setProperty("--gold-hi", mix(255, .55)); root.setProperty("--gold-lo", mix(0, .3));
  }

  function renderCoins() {
    $("coins").innerHTML = (site.tirelire.montants || []).map(function (v, i) {
      v = Number(v); if (!(v > 0)) return "";
      var cls = v < 1 ? "cent" : v <= 2 ? "bi" : "big";
      var label = v < 1 ? Math.round(v * 100) + "<sup>c</sup>" : (v % 1 ? v.toFixed(2).replace(".", lang === "fr" ? "," : ".") : v) + "<sup>€</sup>";
      return '<button class="coin ' + cls + '" type="button" data-li="tirelire.montants:' + i + '" data-v="' + v + '" aria-label="' + esc(t("add", euro(v))) + '"><span>' + label + "</span></button>";
    }).join("");
    $("customForm").hidden = site.tirelire.autreMontant === false;
  }

  function motifs() { return site.tirelire.motifs || []; }
  function motifLabel() { return tr(motifs()[motifIdx]); }
  function renderMotifs() {
    if (motifIdx >= motifs().length) motifIdx = 0;
    $("motifs").innerHTML = motifs().map(function (m, i) {
      return '<button type="button" class="chip" aria-pressed="' + (i === motifIdx) + '" data-li="tirelire.motifs:' + i + '" data-m="' + i + '">' + esc(tr(m)) + "</button>";
    }).join("");
  }

  function renderAbout() {
    $("aboutText").setAttribute("data-e", "infos.aPropos"); $("aboutText").setAttribute("data-multi", "");
    $("aboutText").innerHTML = String(tr(site.infos.aPropos)).split(/\n\s*\n/).filter(Boolean)
      .map(function (p) { return "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>"; }).join("");
    var h = site.infos.horaires || [];
    $("hours").innerHTML = h.length ? h.map(function (r, i) { return '<li data-li="infos.horaires:' + i + '"><span data-e="infos.horaires.' + i + '.label">' + esc(tr(r.label)) + '</span><b data-e="infos.horaires.' + i + '.valeur">' + esc(tr(r.valeur)) + "</b></li>"; }).join("")
      : "<li><span>" + esc(t("hoursSoon")) + "</span></li>";
  }

  /* ---------- structure de la page : ordre, sections masquées, sections ajoutées ---------- */
  var BUILTIN = ["projets", "apropos", "ghriba", "catalogue", "beracha", "rib", "contact"];
  function renderStructure() {
    var main = document.querySelector("main.content"), foot = main && main.querySelector(".footer");
    if (!main || !foot) return;
    var st = site.structure || {}, masques = st.masques || [], blocs = site.blocs || [];
    var ids = BUILTIN.concat(blocs.map(function (b) { return b.id; }));
    /* sections ajoutées */
    main.querySelectorAll("section.bloc").forEach(function (el) { if (ids.indexOf(el.id) < 0) el.remove(); });
    blocs.forEach(function (b, i) {
      var el = $(b.id);
      if (!el) { el = document.createElement("section"); el.id = b.id; main.insertBefore(el, foot); }
      el.className = "section bloc bloc-" + (b.type || "texte");
      el.innerHTML = blocHtml(b, i);
      el.querySelectorAll("[data-bgsrc]").forEach(function (x) { bgImg(x, x.getAttribute("data-bgsrc")); });
      el.querySelectorAll("img[data-src]").forEach(function (im) { S.resolve(im.getAttribute("data-src")).then(function (u) { im.src = u; }); });
      el.querySelectorAll("[data-play]").forEach(function (bt) {
        bt.addEventListener("click", function (e) {
          if (E()) return; e.stopPropagation();
          var box = bt.parentNode;
          S.resolve(b.video).then(function (u) { box.innerHTML = '<video controls autoplay playsinline' + (b.poster ? ' poster="' + esc(b.poster) + '"' : "") + ' src="' + esc(u) + '"></video>'; });
        });
      });
      el.querySelectorAll(".bloc-ph[data-full]").forEach(function (x) {
        x.addEventListener("click", function () { if (E()) return; items = (b.photos || []).filter(function (p) { return p.src; }).map(function (p) { return { type: "image", src: p.src, titre: p.legende }; });
          openLightbox(Math.max(0, items.map(function (p) { return p.src; }).indexOf(x.getAttribute("data-full")))); });
      });
      observe(el.querySelectorAll(".reveal"));
    });
    /* ordre */
    var ordre = (st.ordre || []).filter(function (id) { return ids.indexOf(id) >= 0; });
    ids.forEach(function (id) { if (ordre.indexOf(id) < 0) ordre.push(id); });
    ordre.forEach(function (id) { var el = $(id); if (el) main.insertBefore(el, foot); });
    /* sections masquées : invisibles pour le public, grisées en mode modification */
    ordre.forEach(function (id) {
      var el = $(id); if (!el) return;
      var off = masques.indexOf(id) >= 0;
      el.classList.toggle("is-masked", off && E());
      if (off) el.hidden = !E();
      else if (id !== "ghriba" && id !== "projets") el.hidden = false;
    });
  }
  function blocHtml(b, i) {
    var P = "blocs." + i + ".", type = b.type || "texte";
    var head = '<div class="sec-head reveal">' +
      (tr(b.surtitre) || E() ? '<div class="eyebrow" data-e="' + P + 'surtitre">' + esc(tr(b.surtitre)) + "</div>" : "") +
      '<h2 class="sec-title" data-e="' + P + 'titre">' + esc(tr(b.titre)) + "</h2>" +
      '<svg class="ornament" viewBox="0 0 120 14"><path d="M0 7h46M74 7h46" stroke="#c9a24b"/><path d="M60 1l5 6-5 6-5-6z" fill="#c9a24b"/></svg></div>';
    var txt = String(tr(b.texte) || "");
    var body = '<div class="bloc-text" data-e="' + P + 'texte" data-multi>' + txt.split(/\n\s*\n/).filter(Boolean).map(function (p) { return "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>"; }).join("") + "</div>";
    if (type === "photos") {
      var ph = b.photos || [];
      return head + (txt || E() ? body : "") + '<div class="bloc-grid" id="grid-' + esc(b.id) + '" data-addlist="' + P + 'photos" data-addlabel="photos">' +
        ph.map(function (x, j) {
          return '<figure class="bloc-ph reveal" data-li="' + P + "photos:" + j + '" data-img="' + P + "photos." + j + '.src" data-full="' + esc(x.src || "") + '" data-cap="' + esc(tr(x.legende)) + '">' +
            (x.src ? '<img alt="" loading="lazy" data-src="' + esc(x.src) + '">' : '<span class="ph">' + ICON.image + "</span>") +
            (tr(x.legende) || E() ? '<figcaption data-e="' + P + "photos." + j + '.legende">' + esc(tr(x.legende)) + "</figcaption>" : "") + "</figure>";
        }).join("") + "</div>";
    }
    if (type === "video") {
      return head + '<div class="bloc-video reveal"><div class="gh-player" data-img="' + P + 'poster" data-vid="' + P + 'video" data-bgsrc="' + esc(b.poster || "") + '">' +
        (b.video ? '<button type="button" class="gh-play" data-play aria-label="' + esc(t("video")) + '">' + ICON.play + "</button>" : '<span class="bloc-empty">' + esc(t("video")) + "</span>") +
        "</div>" + body + "</div>";
    }
    return head + '<div class="bloc-split reveal' + (b.sens === "droite" ? " rev" : "") + '"><div class="bloc-photo" data-img="' + P + 'photo" data-bgsrc="' + esc(b.photo || "") + '">' +
      (b.photo ? "" : '<span class="ph">' + ICON.image + "</span>") + "</div>" + body + "</div>";
  }

  /* ---------- De Safed à Jérusalem ---------- */
  function renderGhriba() {
    var g = site.ghriba, sec = $("ghriba");
    if (!sec) return;
    sec.hidden = !g || (g.actif === false && !E());
    if (!g) return;
    var P = "ghriba.";
    var film = g.film || {};
    var h = '<div class="gh-film reveal">' +
      '<div class="gh-player" id="ghPlayer" data-img="ghriba.film.poster" data-bg="' + esc(film.poster || "") + '">' +
      (film.src ? '<button type="button" class="gh-play" id="ghPlay" aria-label="' + esc(t("video")) + '">' + ICON.play + "</button>" : "") + "</div>" +
      '<div class="gh-film-cap"><span class="eyebrow">' + esc(t("mainFilm")) + '</span><h3 data-e="ghriba.film.titre">' + esc(tr(film.titre)) + '</h3><p data-e="ghriba.film.texte">' + esc(tr(film.texte)) + "</p></div></div>";
    var ch = g.chiffres || [];
    if (ch.length) h += '<div class="gh-stats reveal">' + ch.map(function (c, i) {
      return '<div class="gh-stat"><b data-e="ghriba.chiffres.' + i + '.valeur">' + esc(tr(c.valeur)) + '</b><span data-e="ghriba.chiffres.' + i + '.label">' + esc(tr(c.label)) + "</span></div>";
    }).join("") + "</div>";
    var ins = g.institutions || [];
    h += '<h3 class="gh-h3 reveal" data-e="ghriba.institutionsTitre">' + esc(tr(g.institutionsTitre)) + "</h3>" +
      '<div class="gh-inst" id="institList">' + ins.map(function (x, i) {
        return '<article class="gh-card reveal" data-li="ghriba.institutions:' + i + '"><div class="gh-logo" data-img="ghriba.institutions.' + i + '.logo">' +
          (x.logo ? '<img alt="" loading="lazy" data-src="' + esc(x.logo) + '">' : '<span class="ph">' + ICON.image + "</span>") + "</div>" +
          '<h4 data-e="ghriba.institutions.' + i + '.nom">' + esc(tr(x.nom)) + "</h4>" +
          ((x.hebreu && x.hebreu !== tr(x.nom)) || E() ? '<span class="gh-he" dir="rtl" lang="he" data-e="ghriba.institutions.' + i + '.hebreu">' + esc(x.hebreu || "") + "</span>" : "") +
          (tr(x.detail) || E() ? '<p data-e="ghriba.institutions.' + i + '.detail">' + esc(tr(x.detail)) + "</p>" : "") + "</article>";
      }).join("") + "</div>" +
      '<p class="gh-note reveal" data-e="ghriba.institutionsNote">' + esc(tr(g.institutionsNote)) + "</p>";
    var b = g.banque || {}, cur = g.devise || "₪";
    h += '<div class="gh-partner reveal"><div class="gh-partner-txt"><div class="eyebrow" style="color:var(--gold)">' + esc(t("ghProject")) + "</div>" +
      '<h3 data-e="ghriba.partenaireTitre">' + esc(tr(g.partenaireTitre)) + '</h3><div class="gh-ptext" data-e="ghriba.partenaireTexte" data-multi>' +
      String(tr(g.partenaireTexte)).split(/\n\s*\n/).filter(Boolean).map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("") + "</div>" +
      '<div class="gh-amounts" dir="ltr">' + (g.montants || []).map(function (m) { return '<span class="gh-amount"><b>' + esc(String(m)) + "</b><small>" + esc(cur) + "</small></span>"; }).join("") + "</div>" +
      '<p class="gh-small" data-e="ghriba.montantsNote">' + esc(tr(g.montantsNote)) + "</p>" +
      '<div class="gh-actions">' +
      (g.whatsapp ? '<a class="pill gold" target="_blank" rel="noopener" href="' + esc(g.whatsapp) + '">' + ICON.chat + "<span>" + esc(t("waWrite", g.contactNom || "")) + "</span></a>" : "") +
      (g.allodons ? '<a class="pill ghost-light" target="_blank" rel="noopener" href="' + esc(g.allodons) + '"><span>' + esc(t("ghAllodons")) + "</span></a>" : "") +
      "</div>" +
      '<p class="gh-small"><span data-e="ghriba.contactTexte">' + esc(tr(g.contactTexte)) + "</span>" + (g.email ? ' <a dir="ltr" href="mailto:' + esc(g.email) + '">' + esc(g.email) + "</a>" : "") + "</p></div>" +
      '<div class="gh-bank"><div class="bc-label">' + esc(t("ghBankTitle")) + "</div>" +
      '<div class="gh-bank-row"><span>' + esc(t("holder")) + '</span><b data-e="ghriba.banque.beneficiaire">' + esc(b.beneficiaire || "") + "</b>" +
      (b.beneficiaireHe ? '<b class="gh-he" dir="rtl" lang="he" data-e="ghriba.banque.beneficiaireHe">' + esc(b.beneficiaireHe) + "</b>" : "") + "</div>" +
      '<div class="gh-bank-grid"><div><span>' + esc(t("bankName")) + '</span><b dir="ltr" data-e="ghriba.banque.banque">' + esc(b.banque || "") + "</b></div>" +
      "<div><span>" + esc(t("branch")) + '</span><b dir="ltr" data-e="ghriba.banque.agence">' + esc(b.agence || "") + "</b></div>" +
      "<div><span>" + esc(t("account")) + '</span><b dir="ltr" class="mono" data-e="ghriba.banque.compte">' + esc(b.compte || "") + "</b>" +
      '<button type="button" class="gh-copy" data-copy="' + esc(b.compte || "") + '">' + esc(t("copy")) + "</button></div></div></div></div>";
    $("ghribaBody").innerHTML = h;
    bgImg($("ghPlayer"), film.poster);
    $("ghribaBody").querySelectorAll("img[data-src]").forEach(function (im) { S.resolve(im.getAttribute("data-src")).then(function (u) { im.src = u; }); });
    var play = $("ghPlay");
    if (play) play.addEventListener("click", function (e) {
      e.stopPropagation();
      S.resolve(film.src).then(function (u) {
        $("ghPlayer").innerHTML = '<video controls autoplay playsinline' + (film.poster ? ' poster="' + esc(film.poster) + '"' : "") + ' src="' + esc(u) + '"></video>';
      });
    });
    $("ghribaBody").querySelectorAll("[data-copy]").forEach(function (bt) {
      bt.addEventListener("click", function () {
        var v = bt.getAttribute("data-copy");
        (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { toast(t("copied")); }, function () { toast(v); });
      });
    });
    observe($("ghribaBody").querySelectorAll(".reveal"));
  }

  /* ---------- nos actions ---------- */
  function projets() { return (site.projets && site.projets.liste) || []; }
  function projet() { return projets().filter(function (p) { return p.id === projId; })[0] || null; }
  function bgImg(el, src) {
    if (!src) return;
    S.resolve(src).then(function (u) { if (u) el.style.backgroundImage = "url('" + u.replace(/'/g, "%27") + "')"; });
  }
  function renderProjects() {
    var list = projets();
    $("projets").hidden = !list.length && !E();
    $("projectList").innerHTML = list.map(function (p) {
      var goal = Number(p.objectif) || 0, got = Number(p.collecte) || 0, pct = goal ? Math.min(100, Math.round(got / goal * 100)) : 0;
      var i = list.indexOf(p);
      return '<article class="project reveal' + (p.id === projId ? " on" : "") + '" data-li="projets.liste:' + i + '">' +
        '<div class="project-img" data-img="projets.liste.' + i + '.photo" data-bg="' + esc(p.photo || "") + '">' + (p.photo ? "" : '<span class="ph">' + ICON.image + esc(t("soon")) + "</span>") + "</div>" +
        '<div class="project-body"><h3 data-e="projets.liste.' + i + '.titre">' + esc(tr(p.titre)) + '</h3><p data-e="projets.liste.' + i + '.texte">' + esc(tr(p.texte)) + "</p>" +
        (goal ? '<div class="progress"><i style="width:' + pct + '%"></i></div><div class="progress-txt"><b>' + esc(t("collected", euro(got))) + "</b><span>" + esc(t("goalOf", euro(goal))) + " · " + pct + "%</span></div>"
          : got ? '<div class="progress-txt"><b>' + esc(t("collected", euro(got))) + "</b></div>" : "") +
        '<button class="btn-support" type="button" data-proj="' + esc(p.id) + '">' + ICON.heart + "<span>" + esc(t("support")) + "</span></button></div></article>";
    }).join("");
    $("projectList").querySelectorAll("[data-bg]").forEach(function (el) { bgImg(el, el.getAttribute("data-bg")); });
    observe($("projectList").querySelectorAll(".reveal"));
    hook();
  }
  function renderCause() {
    var p = projet();
    $("cause").hidden = !p;
    if (!p) return;
    $("causeName").textContent = tr(p.titre);
    $("causeImg").style.backgroundImage = "";
    bgImg($("causeImg"), p.photo);
  }
  function chooseProject(id) {
    projId = id;
    renderCause();
    document.querySelectorAll(".project").forEach(function (el) { el.classList.toggle("on", !!el.querySelector('[data-proj="' + id + '"]')); });
    var panel = $("tirelire");
    if (innerWidth <= 900) panel.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
    else panel.scrollTo({ top: panel.scrollHeight, behavior: reduceMotion ? "auto" : "smooth" });
    panel.classList.remove("glow"); void panel.offsetWidth; panel.classList.add("glow");
    $("cause").classList.remove("pop"); void $("cause").offsetWidth; $("cause").classList.add("pop");
    bump();
  }

  /* ---------- bénédiction ---------- */
  function renderBeracha() {
    var b = site.beracha || {};
    $("beracha").hidden = b.actif === false;
    $("ctaBeracha").hidden = b.actif === false;
    $("berachaPhoto").style.backgroundImage = "";
    bgImg($("berachaPhoto"), b.photo);
    var types = b.types || [];
    if (btype >= types.length) btype = 0;
    $("berachaTypes").innerHTML = types.map(function (x, i) {
      return '<button type="button" class="btype" role="radio" aria-checked="' + (i === btype) + '" data-li="beracha.types:' + i + '" data-bt="' + i + '">' + esc(tr(x)) + "</button>";
    }).join("");
    $("berachaMerci").textContent = tr(b.merci);
  }
  function sendBeracha(e) {
    e.preventDefault();
    var f = $("berachaForm"), err = $("berachaErr"), v = function (n) { return f.elements[n].value.trim(); };
    err.textContent = "";
    if (!v("nom")) { err.textContent = t("bNameReq"); f.elements.nom.focus(); return; }
    if (f.elements.rappel.checked && !v("telephone")) { err.textContent = t("bPhoneReq"); f.elements.telephone.focus(); return; }
    if (!f.elements.accord.checked) { err.textContent = t("bConsentReq"); return; }
    var types = (site.beracha && site.beracha.types) || [];
    var btn = $("berachaBtn"); btn.disabled = true; btn.lastChild.textContent = t("bSending");
    S.bless.send({
      nom: v("nom"), mere: v("mere"), type: types[btype] ? U.tr(types[btype], "fr") + (lang !== "fr" ? " / " + tr(types[btype]) : "") : "",
      message: v("message"), telephone: v("telephone"), email: v("email"), rappel: f.elements.rappel.checked, accord: true, site: v("site"), langue: lang
    }).then(function () {
      f.reset(); f.hidden = true; $("berachaDone").hidden = false;
    }).catch(function (er) { err.textContent = er.message; })
      .then(function () { btn.disabled = false; btn.lastChild.textContent = t("bSend"); });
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
    items = galleryItems = all.filter(function (m) { return filter === "*" || m.categorie === filter; });
    var g = $("gallery");
    if (!items.length) { g.innerHTML = '<div class="empty">' + esc(t("emptyCat")) + "</div>"; hook(); return; }
    g.innerHTML = items.map(function (m, i) {
      var cat = catName(m.categorie), text = tr(m.texte);
      return '<button class="tile" type="button" data-li="catalogue.medias:' + all.indexOf(m) + '" data-i="' + i + '" aria-label="' + esc(tr(m.titre) || t("video")) + '">' +
        '<span class="tile-media" data-src="' + esc(m.src) + '" data-type="' + esc(m.type) + '"' + (m.poster ? ' data-poster="' + esc(m.poster) + '"' : "") + "></span>" +
        (m.type === "video" ? '<span class="play">' + ICON.play + "</span>" : "") +
        '<span class="tile-cap">' + (cat ? '<span class="tile-cat">' + esc(cat) + "</span>" : "") +
        '<span class="tile-title">' + esc(tr(m.titre)) + "</span>" +
        (text ? '<span class="tile-text">' + esc(text) + "</span>" : "") + "</span></button>";
    }).join("");
    g.querySelectorAll(".tile-media").forEach(fillThumb);
    observe(g.querySelectorAll(".tile"));
    hook();
  }

  function fillThumb(el) {
    var src = el.getAttribute("data-src"), type = el.getAttribute("data-type");
    if (!src) { el.outerHTML = '<span class="ph">' + ICON.image + esc(t("soon")) + "</span>"; return; }
    var yt = U.youtube(src), vm = U.vimeo(src);
    if (type === "video" && yt) { el.outerHTML = '<img class="yt-thumb" loading="lazy" alt="" src="https://i.ytimg.com/vi/' + yt + '/hqdefault.jpg">'; return; }
    if (type === "video" && vm) { el.outerHTML = '<span class="ph">' + ICON.play + "Vimeo</span>"; return; }
    var poster = el.getAttribute("data-poster");
    if (type === "video" && poster) { S.resolve(poster).then(function (u) { if (el.parentNode) el.outerHTML = '<img loading="lazy" alt="" src="' + esc(u) + '">'; }); return; }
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
        box.innerHTML = (m.type === "video" ? '<video controls autoplay playsinline' + (m.poster ? ' poster="' + esc(m.poster) + '"' : "") + ' src="' + esc(u) + '"></video>' : '<img alt="' + esc(tr(m.titre)) + '" src="' + esc(u) + '">') + cap;
      });
    }
    var many = items.length > 1;
    document.querySelector(".lb-prev").hidden = !many; document.querySelector(".lb-next").hidden = !many;
    lb.classList.add("open"); document.body.style.overflow = "hidden";
  }
  function closeLightbox() { $("lightbox").classList.remove("open"); $("lbMedia").innerHTML = ""; document.body.style.overflow = ""; }

  /* ---------- RIB & contact ---------- */
  function ribRow(k, v, mono, path) {
    if (!v && !(path && E())) return "";
    return '<div class="rib-row"><div><div class="k">' + esc(k) + '</div><div class="v' + (mono ? ' mono" dir="ltr' : "") + '"' + (path ? ' data-e="' + path + '"' : "") + ">" + esc(v) + "</div></div>" +
      '<button class="copy" type="button" data-copy="' + esc(v) + '">' + ICON.copy + esc(t("copy")) + "</button></div>";
  }
  function renderRib() {
    var r = site.rib;
    $("ribRows").innerHTML = ribRow(t("holder"), r.titulaire, false, "rib.titulaire") + ribRow("IBAN", r.iban, true, "rib.iban") + ribRow("BIC", r.bic, true, "rib.bic") +
      ribRow(t("ref"), r.reference, false, "rib.reference") + '<button class="btn-dark" type="button" id="copyAll">' + ICON.copy + " " + esc(t("copyAll")) + "</button>";
  }
  function renderContact() {
    var c = site.contact, out = "", ed = E();
    if (c.adresse || ed) {
      var map = c.carte || ("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(c.adresse));
      out += '<a class="card contact-item" href="' + esc(map) + '" target="_blank" rel="noopener"><span class="contact-ico">' + ICON.pin + '</span><span><span class="k">' + esc(t("address")) + '</span><span class="v" data-e="contact.adresse">' + esc(c.adresse || "") + "</span></span></a>";
    }
    if (c.telephone || ed) out += '<a class="card contact-item" href="tel:' + esc(String(c.telephone || "").replace(/[^\d+]/g, "")) + '"><span class="contact-ico">' + ICON.phone + '</span><span><span class="k">' + esc(t("phone")) + '</span><span class="v" dir="ltr" data-e="contact.telephone">' + esc(c.telephone || "") + "</span></span></a>";
    if (c.email || ed) out += '<a class="card contact-item" href="mailto:' + esc(c.email || "") + '"><span class="contact-ico">' + ICON.mail + '</span><span><span class="k">' + esc(t("email")) + '</span><span class="v" dir="ltr" data-e="contact.email">' + esc(c.email || "") + "</span></span></a>";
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
      .replace(/\{langue\}/g, lang).replace(/\{projet\}/g, encodeURIComponent(projet() ? tr(projet().titre) : "")) : "";
  }
  function reference() {
    if (ext) return [site.rib.reference, ext.ref].filter(Boolean).join(" – ").slice(0, 140);
    return [site.rib.reference, projet() ? U.tr(projet().titre, "fr") : "", motifIdx ? motifLabel() : "", dedicace()].filter(Boolean).join(" – ").slice(0, 140);
  }
  function epcQR() {
    if (!window.qrcode || !site.paiement || site.paiement.virementInstantane === false) return "";
    var r = site.rib, iban = String(r.iban || "").replace(/\s/g, "");
    if (!iban) return "";
    try {
      window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs["UTF-8"];
      var q = window.qrcode(0, "M");
      q.addData(["BCD", "002", "1", "SCT", String(r.bic || "").replace(/\s/g, ""), String(r.titulaire || "").slice(0, 70), iban,
        "EUR" + total.toFixed(2), "", "", reference().slice(0, 140)].join("\n"), "Byte");
      q.make();
      return '<div class="qr"><div class="qr-code">' + q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }) + '</div><div><b>' + esc(t("instant")) + "</b><p>" + esc(t("qrHint")) + "</p></div></div>";
    } catch (e) { return ""; }
  }
  function openDon() {
    if (total <= 0) return;
    var tl = site.tirelire, pay = site.paiement || {};
    $("sheetAmount").textContent = euro(total);
    $("sheetNote").textContent = ext ? ext.note : [projet() ? tr(projet().titre) : "", motifIdx ? motifLabel() : "", dedicace(), tl.deductionFiscale ? t("realCost", euro(realCost())) : ""].filter(Boolean).join(" · ");
    restoreSheet();
    var min = Number(pay.minimumCarte) || 1, stripeOn = !!(pay.stripeActif && pay.clePublique) && S.mode() === "serveur";
    $("stripeBox").hidden = !stripeOn || total < min;
    $("payMin").hidden = !stripeOn || total >= min;
    $("payMin").textContent = t("payMin", euro(min));
    $("recuBox").hidden = pay.recuFiscal === false;
    $("payErr").textContent = "";
    $("payBtn").textContent = t("pay", euro(total));
    if (stripeOn && total >= min) setupStripe();
    var allo = $("optAllo"); allo.hidden = !pay.allodons; if (pay.allodons) allo.href = pay.allodons;
    var url = payUrl(), card = $("optCard");
    card.hidden = !url; if (url) card.href = url;
    card.querySelector("b").textContent = stripeOn ? t("otherPay") : t("card");
    var r = site.rib, tb = $("transferBox");
    tb.innerHTML = epcQR() + ribRow(t("amount"), euro(total)) + ribRow(t("holder"), r.titulaire) + ribRow("IBAN", r.iban, true) + ribRow("BIC", r.bic, true) +
      ribRow(t("reference"), reference()) + '<p class="hint">' + esc(t("transferHint")) + "</p>";
    tb.classList.toggle("show", !url && !stripeOn && !pay.allodons);
    $("thanks").textContent = "";
    $("donModal").classList.add("open"); document.body.style.overflow = "hidden";
  }

  /* ---------- paiement direct : Stripe (carte, Apple Pay, Google Pay) ---------- */
  var stripe = null, elements = null, stripeLang = "";
  function loadStripeJs() {
    if (window.Stripe) return Promise.resolve();
    return new Promise(function (ok, ko) {
      var sc = document.createElement("script"); sc.src = "https://js.stripe.com/v3/"; sc.onload = ok; sc.onerror = function () { ko(new Error("Stripe")); };
      document.head.appendChild(sc);
    });
  }
  function cents() { return Math.round(total * 100); }
  function setupStripe() {
    if (elements && stripeLang === lang) { elements.update({ amount: cents() }); return; }
    loadStripeJs().then(function () {
      stripe = stripe || window.Stripe(site.paiement.clePublique);
      stripeLang = lang;
      $("expressEl").innerHTML = ""; $("paymentEl").innerHTML = "";
      $("expressEl").hidden = true; $("orCard").hidden = true;
      elements = stripe.elements({
        mode: "payment", amount: cents(), currency: "eur", locale: lang,
        appearance: { theme: "stripe", variables: { colorPrimary: "#0a1430", colorText: "#1b1d29", borderRadius: "12px", fontFamily: "Manrope, system-ui, sans-serif" } },
        fonts: [{ cssSrc: "https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;700&display=swap" }]
      });
      var express = elements.create("expressCheckout", { buttonHeight: 50, buttonType: { applePay: "donate", googlePay: "donate" }, buttonTheme: { applePay: "black", googlePay: "black" } });
      express.on("ready", function (ev) { var has = ev.availablePaymentMethods && Object.keys(ev.availablePaymentMethods).some(function (k) { return ev.availablePaymentMethods[k]; }); $("orCard").hidden = !has; $("expressEl").hidden = !has; });
      express.on("loaderror", function () { $("expressEl").hidden = true; $("orCard").hidden = true; });
      express.on("click", function (ev) { if (!checkReceipt()) return; ev.resolve(); });
      express.on("confirm", function () { confirmPay(); });
      express.mount("#expressEl");
      var pe = elements.create("payment", { layout: "tabs", wallets: { applePay: "never", googlePay: "never" } });
      pe.on("loaderror", function () { $("stripeBox").hidden = true; elements = null; $("transferBox").classList.add("show"); });
      pe.mount("#paymentEl");
    }).catch(function () { $("stripeBox").hidden = true; });
  }
  function donor() {
    return { recu: $("recuChk").checked, nom: $("recuNom").value.trim(), email: $("recuEmail").value.trim(), adresse: $("recuAdresse").value.trim() };
  }
  function checkReceipt() {
    var d = donor();
    if (d.recu && (!d.nom || !d.adresse || !/^\S+@\S+\.\S+$/.test(d.email))) { $("payErr").textContent = t("receiptReq"); return false; }
    $("payErr").textContent = ""; return true;
  }
  function confirmPay() {
    if (!elements || !checkReceipt()) return;
    var btn = $("payBtn"), err = $("payErr");
    btn.disabled = true; btn.textContent = t("paying"); err.textContent = "";
    var p = projet();
    try { sessionStorage.setItem("lagriba.donor", JSON.stringify(donor())); } catch (e) { /* privé */ }
    elements.submit().then(function (r) {
      if (r.error) throw r.error;
      if (ext) return S.pay.intent({ montant: total, motif: "Tirelire quotidienne", projet: ext.projetNom || "", projetId: ext.projetId || "", dedicace: ext.ref, langue: lang, tirelire: ext.token || "" });
      return S.pay.intent({ montant: total, motif: motifLabel(), projet: p ? U.tr(p.titre, "fr") : "", projetId: p ? p.id : "", dedicace: dedicace(), langue: lang });
    }).then(function (j) {
      return stripe.confirmPayment({ elements: elements, clientSecret: j.clientSecret, redirect: "if_required",
        confirmParams: { return_url: location.origin + location.pathname + "?lang=" + lang } });
    }).then(function (r) {
      if (r.error) throw r.error;
      if (r.paymentIntent && r.paymentIntent.status === "succeeded") return paid(r.paymentIntent.id);
      throw new Error(t("payFail"));
    }).catch(function (e) { err.textContent = (e && e.message) || t("payFail"); })
      .then(function () { btn.disabled = false; btn.textContent = t("pay", euro(total)); });
  }
  function paid(id) {
    var d; try { d = JSON.parse(sessionStorage.getItem("lagriba.donor") || "{}"); } catch (e) { d = {}; }
    S.pay.done(id, d).catch(function () { /* le don est payé ; l'enregistrement sera visible dans Stripe */ });
    try { sessionStorage.removeItem("lagriba.donor"); } catch (e) { /* privé */ }
    showPaid(d.recu);
    if (ext) { var cb = ext.onPaid; ext = null; total = prevTotal; updateTotal(false); if (cb) cb(id); return; }
    total = 0; updateTotal(true);
  }
  var sheetHTML = "";
  function showPaid(recu) {
    if (!sheetHTML) sheetHTML = $("sheetBody").innerHTML;
    $("sheetBody").innerHTML = '<div class="paid">' + ICON.check + "<h3>" + esc(t("paidTitle")) + "</h3><p>" + esc(tr(site.tirelire.merci)) + "</p>" +
      (recu ? "<small>" + esc(t("paidReceipt")) + "</small>" : "") + "</div>";
    if (!$("donModal").classList.contains("open")) { $("sheetAmount").textContent = ""; $("sheetNote").textContent = ""; $("donModal").classList.add("open"); document.body.style.overflow = "hidden"; }
  }
  function restoreSheet() {
    if (!sheetHTML) return;
    $("sheetBody").innerHTML = sheetHTML; sheetHTML = "";
    elements = null; render();
  }
  function closeDon() {
    $("donModal").classList.remove("open"); document.body.style.overflow = "";
    if (ext) { ext = null; total = prevTotal; updateTotal(false); }
  }
  /* la tirelire quotidienne ouvre la même fenêtre de paiement, avec son propre montant */
  function donate(amount, ctx) {
    if (!ext) prevTotal = total;
    ext = ctx; total = Math.round(amount * 100) / 100;
    openDon();
  }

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
    $("donModal").addEventListener("click", function (e) {
      if (e.target.closest("#optTransfer")) $("transferBox").classList.toggle("show");
      if (e.target.closest("#optCard") || e.target.closest("#optAllo")) $("thanks").textContent = tr(site.tirelire.merci);
      if (e.target.closest("#payBtn")) confirmPay();
    });
    $("donModal").addEventListener("change", function (e) { if (e.target.id === "recuChk") $("recuFields").hidden = !e.target.checked; });
    $("projectList").addEventListener("click", function (e) { var b = e.target.closest("[data-proj]"); if (b) chooseProject(b.getAttribute("data-proj")); });
    $("causeClear").addEventListener("click", function () { projId = ""; renderCause(); document.querySelectorAll(".project.on").forEach(function (el) { el.classList.remove("on"); }); });
    $("berachaTypes").addEventListener("click", function (e) {
      var b = e.target.closest("[data-bt]"); if (!b) return;
      btype = Number(b.getAttribute("data-bt"));
      $("berachaTypes").querySelectorAll(".btype").forEach(function (x) { x.setAttribute("aria-checked", String(x === b)); });
    });
    $("berachaForm").addEventListener("submit", sendBeracha);
    $("berachaAgain").addEventListener("click", function () { $("berachaDone").hidden = true; $("berachaForm").hidden = false; });
    $("filters").addEventListener("click", function (e) { var b = e.target.closest(".filter"); if (b) { filter = b.getAttribute("data-f"); renderGallery(); } });
    $("gallery").addEventListener("click", function (e) {
      var tile = e.target.closest(".tile"); if (!tile) return;
      var i = Number(tile.getAttribute("data-i"));
      items = galleryItems;
      if (!items[i] || !items[i].src) { tile.classList.remove("nudge"); void tile.offsetWidth; tile.classList.add("nudge"); return; }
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

  /* Pont vers le mode modification (assets/edit.js) */
  window.Lagriba = {
    site: function () { return site; }, render: render, lang: function () { return lang; }, setLang: setLang,
    S: S, U: U, esc: esc, tr: tr, toast: toast, t: t, I18N: I18N, euro: euro, donate: donate,
    projets: projets, bump: bump, clink: clink, reduceMotion: reduceMotion
  };

  /* Bouton « Modifier le site » : visible seulement pour l'administrateur connecté. */
  function editButton() {
    if (window.LagribaEditBoot) { window.LagribaEditBoot(); return; }
    var show = function () {
      var fab = $("editFab"), map = { tirelire: "tirelire", projets: "projets", beracha: "beracha", apropos: "infos", catalogue: "catalogue", rib: "rib", contact: "contact" };
      fab.hidden = false;
      var upd = function () {
        var sec = "general", y = innerHeight * .4;
        Object.keys(map).forEach(function (id) { var el = $(id); if (!el || el.hidden) return; var r = el.getBoundingClientRect(); if (r.top < y && r.bottom > y) sec = map[id]; });
        fab.href = "admin.html#" + sec;
      };
      upd(); addEventListener("scroll", upd, { passive: true });
    };
    if (S.mode() === "serveur") S.auth.status().then(function (st) { if (st.connecte) show(); }).catch(function () {});
    else { try { if (localStorage.getItem("lagriba.admin") === "1") show(); } catch (e) { /* privé */ } }
  }
  /* Retour d'une page de validation bancaire (3D Secure) */
  function stripeReturn() {
    var q = new URLSearchParams(location.search), id = q.get("payment_intent");
    if (!id) return;
    history.replaceState(null, "", location.pathname + (q.get("lang") ? "?lang=" + q.get("lang") : ""));
    if (q.get("redirect_status") === "succeeded") paid(id); else toast(t("payFail"));
  }

  S.load().then(function (data) {
    site = data;
    total = parseAmount((function () { try { return sessionStorage.getItem("lagriba.total"); } catch (e) { return ""; } })());
    setLang(pickLang(), false);
    bind();
    observe(document.querySelectorAll(".reveal"));
    editButton();
    stripeReturn();
  }).catch(function (e) {
    document.body.insertAdjacentHTML("afterbegin", '<p style="padding:20px;color:#900">' + esc(t("loadError") + e.message) + "</p>");
  }).then(function () { setTimeout(function () { $("loader").classList.add("done"); }, 250); });
})();
