/* Lagriba — « Ma tirelire de chaque jour ».
 * Chaque donateur a sa propre tirelire, gardée sur le serveur et ouverte par un lien secret :
 * il y dépose sa petite pièce chaque jour ; une fois l'objectif atteint (montant ou date), il règle la totalité.
 * Une pièce déposée ne s'enlève pas, sauf par « Corriger ». Rappel quotidien : calendrier du téléphone ou e-mail. */
(function () {
  "use strict";
  var L, S, $ = function (id) { return document.getElementById(id); };
  var token = null, tl = null, loading = false, panel = "", draft = null, error = "", finding = false, found = null, journal = null;
  var KEY = "lagriba.tl";

  var TXT = {
    fr: {
      tabNow: "Don immédiat", tabDaily: "Ma tirelire de chaque jour",
      introT: "Une pièce chaque jour", introP: "Ouvrez votre propre tirelire : chaque jour, vous y glissez votre petite pièce. Quand elle est pleine, vous donnez la totalité en une fois.",
      piece: "Ma pièce du jour", fill: "Ma tirelire est remise…", byAmount: "quand elle atteint", byDate: "à une date", amountPh: "20", until: "Le",
      forWhat: "Pour", general: "Don général", name: "Mon prénom (facultatif)", remind: "Rappel chaque jour à", open: "Ouvrir ma tirelire",
      day: "Jour", of: "sur {x}", box: "Tirelire de {x}", boxNo: "Tirelire n° {x}", drop: "Déposer ma pièce du jour · {x}", done: "Pièce du jour déposée ✓ À demain !",
      extra: "Ajouter une pièce en plus", missed: "{n} jour(s) sans pièce", catchUp: "Rattraper · {x}", left: "Encore {n} jour(s) à {x}", leftDate: "Remise le {d} · encore {n} jour(s)",
      fullT: "Votre tirelire est pleine !", fullDate: "C'est le jour de la remettre !", payAll: "Payer la totalité · {x}", payNow: "Payer maintenant ce qu'elle contient ({x})",
      declared: "J'ai payé par virement ou Allodons", confirmDeclared: "Confirmez-vous avoir réglé {x} par virement ou par Allodons ?",
      paidT: "Merci, tirelire réglée !", paidP: "Votre tirelire n° {id} de {x} est remise. Tizkou lemitsvot !", again: "Commencer une nouvelle tirelire", count: "{n} tirelire(s) déjà remplie(s)",
      tRemind: "Rappel", tLink: "Autre appareil", tFix: "Corriger", tSet: "Réglages",
      cal: "Ajouter le rappel au calendrier du téléphone", calHint: "Un rappel chaque jour à l'heure choisie, même sans internet.",
      mail: "Ou recevoir un e-mail chaque jour", mailPh: "votre@email.fr", save: "Enregistrer", saved: "Enregistré ✓",
      linkHint: "Gardez ce lien : il ouvre votre tirelire sur n'importe quel téléphone ou ordinateur.", copy: "Copier le lien", copied: "Lien copié",
      fixHint: "Une pièce déposée reste dans la tirelire. En cas d'erreur seulement, vous pouvez la retirer.", remove: "Retirer", confirmFix: "Retirer cette pièce de {x} (correction) ?", noCoin: "Aucune pièce pour l'instant.",
      other: "Autre", amountReq: "Indiquez le montant à atteindre.", dateReq: "Choisissez une date à venir.", pieceReq: "Choisissez votre pièce du jour.",
      notFound: "Cette tirelire est introuvable.", creating: "Ouverture…", today: "aujourd'hui", extraPh: "Montant (€)", add: "Ajouter",
      phone: "Mon téléphone", code: "Code secret (4 chiffres)", codeKeep: "Nouveau code (laisser vide = inchangé)",
      protectHint: "Avec votre téléphone et votre code, vous retrouvez votre tirelire et tout son historique sur n'importe quel appareil, même si vous changez de téléphone.",
      phoneReq: "Indiquez votre numéro de téléphone.", codeReq: "Choisissez un code secret de 4 à 6 chiffres.",
      haveOne: "J'ai déjà une tirelire : la retrouver", findT: "Retrouver ma tirelire", findP: "Entrez le téléphone et le code secret choisis à l'ouverture de votre tirelire.",
      findBtn: "Retrouver", back: "Retour", choose: "Plusieurs tirelires trouvées, choisissez :", openIt: "Ouvrir",
      tHist: "Historique", histTotal: "Total déposé depuis le début", histDays: "{n} jour(s) avec une pièce", histCycle: "Tirelire n° {x}", histNow: "en cours",
      kJour: "pièce du jour", kPlus: "pièce en plus", kRatt: "rattrapage", removed: "retirée le {x}", loadingH: "Chargement de l'historique…", seeHist: "Voir tout mon historique",
      protectedOk: "✓ Protégée : retrouvez-la partout avec le téléphone {x} et votre code.", protectT: "Protéger et retrouver ma tirelire partout", protectBtn: "Protéger ma tirelire",
      ics: "Ma pièce du jour pour la tirelire ({x})", icsD: "Déposer ma pièce : {u}"
    },
    en: {
      tabNow: "Give now", tabDaily: "My daily tzedakah box",
      introT: "A coin every day", introP: "Open your own tzedakah box: every day, drop in your small coin. When it is full, give the whole amount at once.",
      piece: "My coin of the day", fill: "My box is given…", byAmount: "when it reaches", byDate: "on a date", amountPh: "20", until: "On",
      forWhat: "For", general: "General donation", name: "My first name (optional)", remind: "Daily reminder at", open: "Open my box",
      day: "Day", of: "of {x}", box: "{x}'s box", boxNo: "Box no. {x}", drop: "Drop my coin of the day · {x}", done: "Today's coin is in ✓ See you tomorrow!",
      extra: "Add an extra coin", missed: "{n} day(s) without a coin", catchUp: "Catch up · {x}", left: "{n} more day(s) at {x}", leftDate: "Given on {d} · {n} day(s) left",
      fullT: "Your box is full!", fullDate: "Today is the day to give it!", payAll: "Pay the full amount · {x}", payNow: "Pay what it holds now ({x})",
      declared: "I paid by bank transfer or Allodons", confirmDeclared: "Do you confirm you paid {x} by bank transfer or Allodons?",
      paidT: "Thank you, box paid!", paidP: "Your box no. {id} of {x} has been given. Tizku lemitzvot!", again: "Start a new box", count: "{n} box(es) already filled",
      tRemind: "Reminder", tLink: "Other device", tFix: "Correct", tSet: "Settings",
      cal: "Add the reminder to my phone calendar", calHint: "A reminder every day at the chosen time, even offline.",
      mail: "Or get an email every day", mailPh: "you@email.com", save: "Save", saved: "Saved ✓",
      linkHint: "Keep this link: it opens your box on any phone or computer.", copy: "Copy link", copied: "Link copied",
      fixHint: "A coin dropped stays in the box. Only in case of a mistake can you remove it.", remove: "Remove", confirmFix: "Remove this {x} coin (correction)?", noCoin: "No coins yet.",
      other: "Other", amountReq: "Enter the amount to reach.", dateReq: "Choose a future date.", pieceReq: "Choose your coin of the day.",
      notFound: "This box cannot be found.", creating: "Opening…", today: "today", extraPh: "Amount (€)", add: "Add",
      phone: "My phone number", code: "Secret code (4 digits)", codeKeep: "New code (leave empty = unchanged)",
      protectHint: "With your phone number and code you can find your box and its full history on any device, even on a new phone.",
      phoneReq: "Enter your phone number.", codeReq: "Choose a secret code of 4 to 6 digits.",
      haveOne: "I already have a box: find it", findT: "Find my box", findP: "Enter the phone number and secret code you chose when opening your box.",
      findBtn: "Find", back: "Back", choose: "Several boxes found, choose one:", openIt: "Open",
      tHist: "History", histTotal: "Total given since the start", histDays: "{n} day(s) with a coin", histCycle: "Box no. {x}", histNow: "current",
      kJour: "coin of the day", kPlus: "extra coin", kRatt: "catch-up", removed: "removed on {x}", loadingH: "Loading history…", seeHist: "See my full history",
      protectedOk: "✓ Protected: find it anywhere with the phone {x} and your code.", protectT: "Protect and find my box anywhere", protectBtn: "Protect my box",
      ics: "My coin of the day for the tzedakah box ({x})", icsD: "Drop my coin: {u}"
    },
    he: {
      tabNow: "תרומה מיידית", tabDaily: "הקופה היומית שלי",
      introT: "מטבע בכל יום", introP: "פתחו קופה משלכם: בכל יום מכניסים מטבע קטן. כשהיא מלאה, תורמים את כל הסכום בבת אחת.",
      piece: "המטבע היומי שלי", fill: "הקופה נמסרת…", byAmount: "כשהיא מגיעה ל", byDate: "בתאריך", amountPh: "20", until: "ב־",
      forWhat: "עבור", general: "תרומה כללית", name: "שם פרטי (לא חובה)", remind: "תזכורת יומית בשעה", open: "פתיחת הקופה שלי",
      day: "יום", of: "מתוך {x}", box: "הקופה של {x}", boxNo: "קופה מס׳ {x}", drop: "הכנסת המטבע היומי · {x}", done: "המטבע היומי הוכנס ✓ להתראות מחר!",
      extra: "הוספת מטבע נוסף", missed: "{n} ימים ללא מטבע", catchUp: "השלמה · {x}", left: "עוד {n} ימים של {x}", leftDate: "נמסרת ב־{d} · עוד {n} ימים",
      fullT: "הקופה שלכם מלאה!", fullDate: "היום מוסרים את הקופה!", payAll: "תשלום הסכום המלא · {x}", payNow: "לשלם עכשיו את מה שבקופה ({x})",
      declared: "שילמתי בהעברה בנקאית או ב־Allodons", confirmDeclared: "האם שילמתם {x} בהעברה בנקאית או ב־Allodons?",
      paidT: "תודה, הקופה שולמה!", paidP: "קופה מס׳ {id} בסך {x} נמסרה. תזכו למצוות!", again: "פתיחת קופה חדשה", count: "{n} קופות כבר מולאו",
      tRemind: "תזכורת", tLink: "מכשיר אחר", tFix: "תיקון", tSet: "הגדרות",
      cal: "הוספת התזכורת ללוח השנה בטלפון", calHint: "תזכורת בכל יום בשעה שנבחרה, גם בלי אינטרנט.",
      mail: "או לקבל מייל בכל יום", mailPh: "you@email.com", save: "שמירה", saved: "נשמר ✓",
      linkHint: "שמרו את הקישור: הוא פותח את הקופה שלכם בכל טלפון או מחשב.", copy: "העתקת הקישור", copied: "הקישור הועתק",
      fixHint: "מטבע שהוכנס נשאר בקופה. רק במקרה של טעות אפשר להוציא אותו.", remove: "הוצאה", confirmFix: "להוציא את המטבע של {x} (תיקון)?", noCoin: "עדיין אין מטבעות.",
      other: "אחר", amountReq: "ציינו את הסכום שיש להגיע אליו.", dateReq: "בחרו תאריך עתידי.", pieceReq: "בחרו את המטבע היומי.",
      notFound: "הקופה לא נמצאה.", creating: "פותח…", today: "היום", extraPh: "סכום (€)", add: "הוספה",
      phone: "מספר הטלפון שלי", code: "קוד סודי (4 ספרות)", codeKeep: "קוד חדש (ריק = ללא שינוי)",
      protectHint: "עם הטלפון והקוד תמצאו את הקופה ואת כל ההיסטוריה שלה בכל מכשיר, גם בטלפון חדש.",
      phoneReq: "ציינו מספר טלפון.", codeReq: "בחרו קוד סודי בן 4 עד 6 ספרות.",
      haveOne: "כבר יש לי קופה: לאתר אותה", findT: "איתור הקופה שלי", findP: "הזינו את הטלפון והקוד הסודי שבחרתם בפתיחת הקופה.",
      findBtn: "איתור", back: "חזרה", choose: "נמצאו כמה קופות, בחרו:", openIt: "פתיחה",
      tHist: "היסטוריה", histTotal: "סך הכול מההתחלה", histDays: "{n} ימים עם מטבע", histCycle: "קופה מס׳ {x}", histNow: "פעילה",
      kJour: "מטבע יומי", kPlus: "מטבע נוסף", kRatt: "השלמה", removed: "הוצא ב־{x}", loadingH: "טוען היסטוריה…", seeHist: "לכל ההיסטוריה שלי",
      protectedOk: "✓ מוגנת: אפשר למצוא אותה בכל מקום עם הטלפון {x} והקוד שלכם.", protectT: "הגנה ואיתור הקופה מכל מקום", protectBtn: "הגנה על הקופה",
      ics: "המטבע היומי לקופת הצדקה ({x})", icsD: "להכנסת המטבע: {u}"
    }
  };
  function T(k, x, n) {
    var l = L ? L.lang() : "fr", s = (TXT[l] || TXT.fr)[k] || TXT.fr[k] || k;
    if (x != null) s = s.replace("{x}", x);
    if (n != null) s = s.replace("{n}", n);
    return s;
  }
  function esc(s) { return L.esc(s == null ? "" : String(s)); }
  function euro(n) { return L.euro(Math.round((Number(n) || 0) * 100) / 100); }

  /* ---------- dates (jour local du donateur) ---------- */
  function ymd(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function today() { return ymd(new Date()); }
  function parse(s) { var p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function diff(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return ymd(d); }
  function fmtDay(s) {
    try { return parse(s).toLocaleDateString(L.lang() === "he" ? "he-IL" : L.lang() === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long" }); } catch (e) { return s; }
  }

  /* ---------- état calculé ---------- */
  function stats() {
    var p = tl.pieces || [], sum = p.reduce(function (a, x) { return a + (Number(x.m) || 0); }, 0);
    sum = Math.round(sum * 100) / 100;
    var t0 = today(), day = Math.max(1, diff(tl.debut, t0) + 1), days = {};
    p.forEach(function (x) { days[x.j] = (days[x.j] || 0) + x.m; });
    var missed = 0;
    for (var d = tl.debut; d < t0; d = addDays(d, 1)) if (!days[d]) missed++;
    var piece = Number(tl.piece) || 0, goal, full, left, totalDays = null;
    if (tl.mode === "date" && tl.dateFin) {
      totalDays = Math.max(1, diff(tl.debut, tl.dateFin) + 1);
      goal = Math.round(piece * totalDays * 100) / 100;
      left = Math.max(0, diff(t0, tl.dateFin));
      full = t0 >= tl.dateFin;
    } else {
      goal = Number(tl.objectif) || 0;
      full = goal > 0 && sum >= goal;
      left = piece > 0 ? Math.max(0, Math.ceil((goal - sum) / piece - 1e-9)) : 0;
      totalDays = piece > 0 ? Math.ceil(goal / piece - 1e-9) : null;
    }
    return { sum: sum, day: day, days: days, done: !!days[t0], missed: missed, goal: goal, full: full, left: left, totalDays: totalDays,
      pct: goal > 0 ? Math.min(100, sum / goal * 100) : 0 };
  }

  /* ---------- pot en verre qui se remplit ---------- */
  function jar(pct) {
    var h = 150, top = 52, y = top + h * (1 - pct / 100), coins = "";
    var n = Math.round(pct / 100 * 26);
    for (var i = 0; i < n; i++) {
      var row = Math.floor(i / 4), col = i % 4, cx = 82 + col * 32 + (row % 2 ? 14 : 0) - (row % 2 && col === 3 ? 28 : 0), cy = top + h - 9 - row * 11;
      coins += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="15" ry="5.5" fill="url(#tlCoin)" stroke="#8a6420" stroke-width=".8"/>';
    }
    return '<svg class="tl-jar" viewBox="0 0 260 230" aria-hidden="true"><defs>' +
      '<linearGradient id="tlGlass" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".18" stop-color="#fff" stop-opacity=".06"/><stop offset=".8" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#fff" stop-opacity=".2"/></linearGradient>' +
      '<linearGradient id="tlFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe7ac"/><stop offset=".4" stop-color="#d9b15d"/><stop offset="1" stop-color="#8d6622"/></linearGradient>' +
      '<radialGradient id="tlCoin" cx="35%" cy="30%"><stop offset="0" stop-color="#fff3c8"/><stop offset=".6" stop-color="#e0b65e"/><stop offset="1" stop-color="#9b7228"/></radialGradient>' +
      '<clipPath id="tlClip"><path d="M70 50 h120 q16 0 16 16 v120 q0 18 -18 18 h-116 q-18 0 -18 -18 v-120 q0 -16 16 -16z"/></clipPath></defs>' +
      '<ellipse cx="130" cy="214" rx="78" ry="7" fill="#000" opacity=".4"/>' +
      '<g clip-path="url(#tlClip)"><rect x="50" y="' + y.toFixed(1) + '" width="160" height="' + (top + h - y + 20).toFixed(1) + '" fill="url(#tlFill)" opacity=".28" class="tl-level"/>' + coins + "</g>" +
      '<path d="M70 50 h120 q16 0 16 16 v120 q0 18 -18 18 h-116 q-18 0 -18 -18 v-120 q0 -16 16 -16z" fill="url(#tlGlass)" stroke="rgba(243,220,156,.6)" stroke-width="2"/>' +
      '<rect x="78" y="30" width="104" height="22" rx="6" fill="url(#tlFill)" stroke="#8a6420"/><rect x="108" y="38" width="44" height="5" rx="2.5" fill="#1a1102"/>' +
      '<path d="M84 64 q-6 50 0 120" stroke="#fff" stroke-opacity=".35" stroke-width="4" fill="none" stroke-linecap="round"/></svg>';
  }

  /* ---------- affichage ---------- */
  function box() { return $("tabJour"); }
  function render() {
    if (!L) return;
    $("tabBtnDon").textContent = T("tabNow");
    $("tabBtnJour").firstChild.textContent = T("tabDaily");
    var el = box(); if (!el || el.hidden) return;
    if (loading) { el.innerHTML = '<div class="tl-loading"><span></span></div>'; return; }
    if (!token || !tl) { el.innerHTML = setupHtml(); bindSetup(); return; }
    el.innerHTML = tl.etat === "payee" ? paidHtml() : activeHtml();
  }

  function chips(name, vals, cur) {
    return vals.map(function (v) {
      return '<button type="button" class="tl-chip" data-pick="' + name + '" data-v="' + v + '" aria-pressed="' + (Number(cur) === v) + '">' + esc(euro(v)) + "</button>";
    }).join("");
  }
  function projectOptions(cur) {
    return '<option value="">' + esc(T("general")) + "</option>" + L.projets().map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (p.id === cur ? " selected" : "") + ">" + esc(L.tr(p.titre)) + "</option>";
    }).join("");
  }
  function settingsForm(d, submit) {
    var pieces = [0.2, 0.35, 0.5, 1, 2, 5], custom = pieces.indexOf(Number(d.piece)) < 0;
    return '<form class="tl-form" id="tlForm" novalidate>' +
      '<div class="tl-f"><span>' + esc(T("piece")) + '</span><div class="tl-chips" dir="ltr">' + chips("piece", pieces, d.piece) +
      '<input class="tl-mini" name="pieceAutre" inputmode="decimal" placeholder="' + esc(T("other")) + '" value="' + (custom && d.piece ? esc(String(d.piece).replace(".", ",")) : "") + '"></div></div>' +
      '<div class="tl-f"><span>' + esc(T("fill")) + '</span><div class="tl-seg" role="radiogroup">' +
      '<button type="button" data-mode="montant" aria-pressed="' + (d.mode !== "date") + '">' + esc(T("byAmount")) + "</button>" +
      '<button type="button" data-mode="date" aria-pressed="' + (d.mode === "date") + '">' + esc(T("byDate")) + "</button></div>" +
      '<div class="tl-goal" ' + (d.mode === "date" ? "hidden" : "") + ' id="tlGoalA"><input class="field-dark" name="objectif" inputmode="decimal" placeholder="' + esc(T("amountPh")) + '" value="' + (d.objectif ? esc(String(d.objectif).replace(".", ",")) : "") + '"><b>€</b></div>' +
      '<div class="tl-goal" ' + (d.mode === "date" ? "" : "hidden") + ' id="tlGoalD"><b>' + esc(T("until")) + '</b><input class="field-dark" type="date" name="dateFin" min="' + addDays(today(), 1) + '" value="' + esc(d.dateFin || "") + '"></div></div>' +
      '<label class="tl-f"><span>' + esc(T("forWhat")) + '</span><select class="field-dark" name="projet">' + projectOptions(d.projet) + "</select></label>" +
      '<div class="tl-row"><label class="tl-f"><span>' + esc(T("name")) + '</span><input class="field-dark" name="nom" maxlength="80" value="' + esc(d.nom || "") + '"></label>' +
      '<label class="tl-f tl-time"><span>' + esc(T("remind")) + '</span><input class="field-dark" type="time" name="heure" value="' + esc(d.heure || "08:00") + '"></label></div>' +
      '<div class="tl-row tl-prot"><label class="tl-f"><span>' + esc(T("phone")) + '</span><input class="field-dark" type="tel" name="telephone" dir="ltr" autocomplete="tel" maxlength="32" value="' + esc(d.telephone || "") + '"></label>' +
      '<label class="tl-f"><span>' + esc(tl ? T("codeKeep") : T("code")) + '</span><input class="field-dark" name="code" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="new-password" dir="ltr"></label></div>' +
      '<p class="tl-hint">' + esc(T("protectHint")) + "</p>" +
      '<p class="tl-err" id="tlErr" role="alert">' + esc(error) + "</p>" +
      '<button class="btn-gold tl-big" type="submit">' + esc(submit) + "</button></form>";
  }
  function setupHtml() {
    if (!draft) draft = { piece: 0.5, mode: "montant", objectif: 20, dateFin: addDays(today(), 30), projet: "", nom: "", heure: "08:00" };
    if (finding) return findHtml();
    return '<div class="tl-intro">' + jar(35) + "<h3>" + esc(T("introT")) + "</h3><p>" + esc(T("introP")) + "</p></div>" +
      '<button type="button" class="btn-ghost tl-w tl-have" data-tl="find">' + esc(T("haveOne")) + "</button>" + settingsForm(draft, T("open"));
  }
  function findHtml() {
    var h = '<div class="tl-intro"><h3>' + esc(T("findT")) + "</h3><p>" + esc(T("findP")) + "</p></div>";
    if (found && found.length > 1) {
      return h + '<p class="tl-hint">' + esc(T("choose")) + '</p><ul class="tl-hist tl-found">' + found.map(function (x) {
        return "<li><span><b>" + esc(x.nom ? T("box", x.nom) : T("boxNo", x.id)) + "</b><br><small>" + esc(T("boxNo", x.id)) + " · " + esc(fmtDay(String(x.cree).slice(0, 10))) + '</small></span><b dir="ltr">' + esc(euro(x.total)) +
          '</b><button type="button" class="btn-ghost" data-tl="pickfound" data-t="' + esc(x.t) + '">' + esc(T("openIt")) + "</button></li>";
      }).join("") + '</ul><button type="button" class="link-btn" data-tl="findback">' + esc(T("back")) + "</button>";
    }
    return h + '<form class="tl-form" id="tlFind" novalidate><label class="tl-f"><span>' + esc(T("phone")) + '</span><input class="field-dark" type="tel" name="telephone" dir="ltr" autocomplete="tel" required></label>' +
      '<label class="tl-f"><span>' + esc(T("code").replace(/\s*\(.*\)/, "")) + '</span><input class="field-dark" name="code" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" dir="ltr" required></label>' +
      '<p class="tl-err" id="tlErr" role="alert">' + esc(error) + "</p>" +
      '<button class="btn-gold tl-big" type="submit">' + esc(T("findBtn")) + '</button><button type="button" class="link-btn" data-tl="findback">' + esc(T("back")) + "</button></form>";
  }
  function readForm(f) {
    var d = {}, err = "";
    var pa = f.elements.pieceAutre.value.trim(), act = f.querySelector('[data-pick="piece"][aria-pressed="true"]');
    d.piece = pa ? Number(pa.replace(",", ".")) : act ? Number(act.getAttribute("data-v")) : 0;
    d.mode = f.querySelector('[data-mode][aria-pressed="true"]').getAttribute("data-mode");
    d.objectif = Number(String(f.elements.objectif.value).replace(",", ".")) || 0;
    d.dateFin = f.elements.dateFin.value;
    d.projet = f.elements.projet.value; d.nom = f.elements.nom.value.trim(); d.heure = f.elements.heure.value || "08:00";
    d.telephone = f.elements.telephone.value.trim(); d.code = f.elements.code.value.trim();
    if (!(d.piece > 0)) err = T("pieceReq");
    else if (d.mode === "montant" && !(d.objectif > 0)) err = T("amountReq");
    else if (d.mode === "date" && !(d.dateFin > today())) err = T("dateReq");
    else if (!tl && d.telephone.replace(/\D/g, "").length < 6) err = T("phoneReq");
    else if ((!tl || d.code) && !/^\d{4,6}$/.test(d.code)) err = T("codeReq");
    else if (tl && d.code && d.telephone.replace(/\D/g, "").length < 6) err = T("phoneReq");
    if (!d.code) delete d.code;
    return { d: d, err: err };
  }
  function bindSetup() {}

  function activeHtml() {
    var s = stats(), pr = projectName(), who = tl.nom ? T("box", tl.nom) : T("boxNo", tl.id);
    var pieceTxt = euro(tl.piece);
    var h = '<div class="tl-head"><div class="tl-day"><small>' + esc(T("day")) + "</small><b>" + s.day + "</b>" +
      (s.totalDays ? "<small>" + esc(T("of", s.totalDays)) + "</small>" : "") + '</div><div class="tl-who"><b>' + esc(who) + "</b><span>" + esc(pr) + "</span></div></div>";
    h += '<div class="tl-stage" id="tlStage">' + jar(s.pct) + '<div class="tl-sum"><b>' + esc(euro(s.sum)) + "</b>" +
      (s.goal ? "<small>" + esc(T("of", euro(s.goal))) + " · " + Math.floor(s.pct) + "%</small>" : "") + "</div></div>";
    if (s.full) {
      h += '<div class="tl-full"><b>' + esc(tl.mode === "date" ? T("fullDate") : T("fullT")) + "</b>" +
        '<button class="btn-gold tl-big" type="button" data-tl="pay">' + esc(T("payAll", euro(s.sum))) + "</button>" +
        '<button class="link-btn" type="button" data-tl="declared">' + esc(T("declared")) + "</button></div>";
    }
    h += s.done ? '<div class="tl-done">' + esc(T("done")) + "</div>"
      : '<button class="btn-gold tl-big' + (s.full ? " tl-sec" : "") + '" type="button" data-tl="drop" id="tlDrop">' + esc(T("drop", pieceTxt)) + "</button>";
    if (s.missed > 0 && !s.full) h += '<div class="tl-missed"><span>' + esc(T("missed", null, s.missed)) + '</span><button type="button" class="tl-chip" data-tl="catchup">' + esc(T("catchUp", euro(s.missed * tl.piece))) + "</button></div>";
    h += strip(s);
    if (!s.full) h += '<p class="tl-left">' + esc(tl.mode === "date" ? T("leftDate", null, s.left).replace("{d}", fmtDay(tl.dateFin)) : T("left", pieceTxt, s.left)) + "</p>";
    h += '<div class="tl-extra"><button type="button" class="link-btn" data-tl="extra">+ ' + esc(T("extra")) + "</button>" +
      (!s.full && s.sum > 0 ? '<button type="button" class="link-btn" data-tl="pay">' + esc(T("payNow", euro(s.sum))) + "</button>" : "") + "</div>";
    if (panel === "extra") h += '<form class="tl-inline" id="tlExtra"><div class="tl-chips" dir="ltr">' + chips("extra", [0.5, 1, 2, 5, 10, 18], 0) + '</div><div class="tl-row2"><input class="field-dark" name="m" inputmode="decimal" placeholder="' + esc(T("extraPh")) + '"><button class="btn-ghost" type="submit">' + esc(T("add")) + "</button></div></form>";
    h += '<div class="tl-tools">' + [["remind", "tRemind", "M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zM18 16V11a6 6 0 0 0-12 0v5l-2 2h16z"], ["link", "tLink", "M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"],
      ["hist", "tHist", "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2"], ["fix", "tFix", "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"], ["set", "tSet", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"]]
      .map(function (x) { return '<button type="button" class="tl-tool" data-tl="panel" data-p="' + x[0] + '" aria-pressed="' + (panel === x[0]) + '"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + x[2] + '"/></svg><span>' + esc(T(x[1])) + "</span></button>"; }).join("") + "</div>";
    h += panelHtml();
    return h;
  }
  function strip(s) {
    var t0 = today(), start = tl.debut > addDays(t0, -13) ? tl.debut : addDays(t0, -13), out = "";
    for (var i = 0; i < 14; i++) {
      var d = addDays(start, i), n = diff(tl.debut, d) + 1;
      if (tl.mode === "date" && tl.dateFin && d > tl.dateFin) break;
      var cls = d > t0 ? "future" : s.days[d] ? "ok" : d === t0 ? "now" : "miss";
      out += '<span class="tl-d ' + cls + (d === t0 ? " today" : "") + '" title="' + esc(fmtDay(d)) + (s.days[d] ? " · " + esc(euro(s.days[d])) : "") + '"><i></i><small>' + n + "</small></span>";
    }
    return '<div class="tl-strip" dir="ltr">' + out + "</div>";
  }
  function projectName() {
    var p = L.projets().filter(function (x) { return x.id === tl.projet; })[0];
    return p ? L.tr(p.titre) : T("general");
  }
  function link() { return location.origin + location.pathname + "?tirelire=" + token; }
  function panelHtml() {
    if (panel === "remind") return '<div class="tl-panel"><button type="button" class="btn-ghost tl-w" data-tl="ics">' + esc(T("cal")) + '</button><p class="tl-hint">' + esc(T("calHint")) + "</p>" +
      '<form class="tl-inline" id="tlMail"><label class="tl-f"><span>' + esc(T("mail")) + '</span><input class="field-dark" type="email" name="email" dir="ltr" placeholder="' + esc(T("mailPh")) + '" value="' + esc(tl.email || "") + '"></label>' +
      '<div class="tl-row2"><input class="field-dark" type="time" name="heure" value="' + esc(tl.heure || "08:00") + '"><button class="btn-ghost" type="submit">' + esc(T("save")) + "</button></div></form></div>";
    if (panel === "link") return '<div class="tl-panel">' + (tl.protegee ? '<p class="tl-ok">' + esc(T("protectedOk", tl.telephone || "")) + "</p>"
        : '<form class="tl-inline" id="tlProtect"><b class="tl-sub">' + esc(T("protectT")) + '</b><div class="tl-row"><label class="tl-f"><span>' + esc(T("phone")) + '</span><input class="field-dark" type="tel" name="telephone" dir="ltr" value="' + esc(tl.telephone || "") + '"></label>' +
          '<label class="tl-f"><span>' + esc(T("code")) + '</span><input class="field-dark" name="code" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" dir="ltr"></label></div><p class="tl-hint">' + esc(T("protectHint")) + '</p><p class="tl-err" id="tlErr2"></p><button class="btn-gold" type="submit">' + esc(T("protectBtn")) + "</button></form>") +
      '<p class="tl-hint">' + esc(T("linkHint")) + '</p><input class="field-dark tl-link" readonly dir="ltr" value="' + esc(link()) + '"><button type="button" class="btn-ghost tl-w" data-tl="copy">' + esc(T("copy")) + "</button></div>";
    if (panel === "hist") return histHtml();
    if (panel === "fix") {
      var p = (tl.pieces || []).map(function (x, i) { return { x: x, i: i }; }).reverse();
      return '<div class="tl-panel"><p class="tl-hint">' + esc(T("fixHint")) + "</p>" + (p.length ? '<ul class="tl-hist">' + p.slice(0, 60).map(function (o) {
        return "<li><span>" + esc(fmtDay(o.x.j)) + '</span><b dir="ltr">' + esc(euro(o.x.m)) + '</b><button type="button" class="link-btn" data-tl="fix" data-i="' + o.i + '">' + esc(T("remove")) + "</button></li>";
      }).join("") + "</ul>" : '<p class="tl-hint">' + esc(T("noCoin")) + "</p>") + "</div>";
    }
    if (panel === "set") return '<div class="tl-panel">' + settingsForm(tl, T("save")) + "</div>";
    return "";
  }
  function histHtml() {
    if (!journal) { loadJournal(); return '<div class="tl-panel"><p class="tl-hint">' + esc(T("loadingH")) + "</p></div>"; }
    var kept = journal.filter(function (p) { return !p.retire; }), total = kept.reduce(function (a, p) { return a + p.montant; }, 0);
    var days = {}; kept.forEach(function (p) { days[p.cycle + ":" + p.jour] = 1; });
    var cycles = {}; journal.forEach(function (p) { (cycles[p.cycle] = cycles[p.cycle] || []).push(p); });
    var kl = { jour: T("kJour"), plus: T("kPlus"), rattrapage: T("kRatt") };
    var h = '<div class="tl-panel tl-journal"><div class="tl-jtot"><small>' + esc(T("histTotal")) + '</small><b dir="ltr">' + esc(euro(total)) + "</b><small>" + esc(T("histDays", null, Object.keys(days).length)) + "</small></div>";
    if (!journal.length) return h + '<p class="tl-hint">' + esc(T("noCoin")) + "</p></div>";
    Object.keys(cycles).sort(function (a, b) { return b - a; }).forEach(function (c) {
      var list = cycles[c], sub = list.filter(function (p) { return !p.retire; }).reduce(function (a, p) { return a + p.montant; }, 0);
      h += '<div class="tl-jcyc"><b>' + esc(T("histCycle", tl.id + (c > 1 ? "·" + c : ""))) + (+c === +tl.cycle && tl.etat !== "payee" ? " · " + esc(T("histNow")) : "") + '</b><b dir="ltr">' + esc(euro(sub)) + '</b></div><ul class="tl-hist tl-jlist">' +
        list.map(function (p) {
          return '<li class="' + (p.retire ? "out" : "") + '"><span>' + esc(fmtDay(p.jour)) + " <small>" + esc(kl[p.type] || p.type) + (p.retire ? " · " + esc(T("removed", fmtDay(String(p.retire).slice(0, 10)))) : "") + '</small></span><b dir="ltr">' + esc(euro(p.montant)) + "</b></li>";
        }).join("") + "</ul>";
    });
    return h + "</div>";
  }
  function loadJournal() {
    if (loadJournal.busy) return; loadJournal.busy = true;
    S.tl.journal(token).then(function (p) { journal = p || []; loadJournal.busy = false; render(); }).catch(function (e) { loadJournal.busy = false; journal = []; fail(e); render(); });
  }
  function paidHtml() {
    var amount = (tl.paiement && tl.paiement.montant) || stats().sum, n = (tl.historique || []).length + 1;
    return '<div class="tl-paid"><svg width="62" height="62" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><path d="M7 12.5l3.2 3L17 9"/></svg>' +
      "<h3>" + esc(T("paidT")) + "</h3><p>" + esc(T("paidP", euro(amount)).replace("{id}", tl.id)) + "</p>" +
      "<small>" + esc(T("count", null, n)) + "</small>" +
      '<button class="btn-gold tl-big" type="button" data-tl="again">' + esc(T("again")) + "</button>" +
      '<button type="button" class="link-btn" data-tl="panel" data-p="hist">' + esc(T("seeHist")) + "</button></div>" + (panel === "hist" ? histHtml() : "");
  }

  /* ---------- actions ---------- */
  function setTl(r) { tl = r.tirelire; error = ""; journal = null; render(); return tl; }
  function fail(e) { L.toast(e.message || String(e)); }
  function load() {
    loading = true; render();
    return S.tl.get(token).then(function (r) { loading = false; setTl(r); }).catch(function (e) {
      loading = false;
      if (e.status === 404) { forget(); L.toast(T("notFound")); }
      render();
    });
  }
  function remember(t) { token = t; try { localStorage.setItem(KEY, t); } catch (e) { /* privé */ } }
  function forget() { token = null; tl = null; journal = null; try { localStorage.removeItem(KEY); } catch (e) { /* privé */ } }

  function create(f) {
    var r = readForm(f); draft = r.d;
    if (r.err) { error = r.err; $("tlErr").textContent = r.err; return; }
    var d = r.d; d.jour = today(); d.langue = L.lang();
    try { d.tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { d.tz = "Europe/Paris"; }
    if (d.mode === "date") d.objectif = 0;
    var b = f.querySelector("[type=submit]"); b.disabled = true; b.textContent = T("creating");
    S.tl.create(d).then(function (j) { remember(j.t); draft = null; panel = ""; setTl(j); L.bump(); })
      .catch(function (e) { error = e.message; b.disabled = false; b.textContent = T("open"); $("tlErr").textContent = e.message; });
  }
  function saveSettings(f) {
    var r = readForm(f);
    if (r.err) { $("tlErr").textContent = r.err; return; }
    if (r.d.mode === "date") r.d.objectif = 0;
    S.tl.set(token, r.d).then(function (j) { panel = ""; setTl(j); L.toast(T("saved")); }).catch(function (e) { $("tlErr").textContent = e.message; });
  }
  function drop(amount, type, from) {
    flyCoin(from);
    L.clink(amount);
    S.tl.coin(token, amount, type, today()).then(function (j) {
      setTl(j);
      var st = $("tlStage"); if (st) { st.classList.remove("tl-pop"); void st.offsetWidth; st.classList.add("tl-pop"); }
    }).catch(fail);
  }
  function flyCoin(from) {
    if (L.reduceMotion || !from) return;
    var st = $("tlStage"); if (!st) return;
    var a = from.getBoundingClientRect(), b = st.getBoundingClientRect();
    var c = document.createElement("span"); c.className = "tl-fly";
    c.style.left = (a.left + a.width / 2 - 16) + "px"; c.style.top = (a.top - 10) + "px";
    document.body.appendChild(c);
    c.animate([{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: "translate(" + (b.left + b.width / 2 - a.left - a.width / 2) + "px," + (b.top + b.height * .18 - a.top) + "px) scale(.7) rotateX(70deg)", opacity: .9 }],
      { duration: 650, easing: "cubic-bezier(.45,.05,.4,1)" }).onfinish = function () { c.remove(); };
  }
  function pay() {
    var s = stats(), p = L.projets().filter(function (x) { return x.id === tl.projet; })[0];
    if (!(s.sum > 0)) return;
    L.donate(s.sum, {
      token: token, ref: "Tirelire " + tl.id, note: (tl.nom ? T("box", tl.nom) : T("boxNo", tl.id)) + " · " + projectName(),
      projetId: p ? p.id : "", projetNom: p ? L.U.tr(p.titre, "fr") : "",
      onPaid: function () { setTimeout(load, 800); }
    });
  }
  function ics() {
    var hm = String(tl.heure || "08:00").replace(":", ""), start = today().replace(/-/g, "");
    var until = tl.mode === "date" && tl.dateFin ? ";UNTIL=" + tl.dateFin.replace(/-/g, "") + "T235959" : "";
    var u = link(), title = T("ics", euro(tl.piece));
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lagriba//Tirelire//FR", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
      "UID:tirelire-" + tl.id + "-" + Date.now() + "@lagriba", "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z",
      "DTSTART:" + start + "T" + hm + "00", "DURATION:PT10M", "RRULE:FREQ=DAILY" + until, "SUMMARY:" + title,
      "DESCRIPTION:" + T("icsD").replace("{u}", u), "URL:" + u,
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + title, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"];
    var blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "rappel-tirelire.ics";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  function onClick(e) {
    var tab = e.target.closest("#ptabs [data-tab]");
    if (tab) { showTab(tab.getAttribute("data-tab")); return; }
    var el = box(); if (!el || !el.contains(e.target)) return;
    var pick = e.target.closest("[data-pick]");
    if (pick) {
      var grp = pick.getAttribute("data-pick");
      if (grp === "extra") { drop(Number(pick.getAttribute("data-v")), "plus", pick); panel = ""; return; }
      el.querySelectorAll('[data-pick="' + grp + '"]').forEach(function (b) { b.setAttribute("aria-pressed", String(b === pick)); });
      var f = pick.closest("form"); if (f && f.elements.pieceAutre) f.elements.pieceAutre.value = "";
      return;
    }
    var mode = e.target.closest("[data-mode]");
    if (mode) {
      var m = mode.getAttribute("data-mode"), form = mode.closest("form");
      form.querySelectorAll("[data-mode]").forEach(function (b) { b.setAttribute("aria-pressed", String(b === mode)); });
      form.querySelector("#tlGoalA").hidden = m === "date"; form.querySelector("#tlGoalD").hidden = m !== "date";
      return;
    }
    var a = e.target.closest("[data-tl]"); if (!a) return;
    var k = a.getAttribute("data-tl"), s = tl ? stats() : null;
    if (k === "find") { finding = true; found = null; error = ""; render(); return; }
    if (k === "findback") { finding = false; found = null; error = ""; render(); return; }
    if (k === "pickfound") { remember(a.getAttribute("data-t")); finding = false; found = null; panel = "hist"; load(); return; }
    if (k === "drop") drop(Number(tl.piece), "jour", a);
    else if (k === "catchup") drop(Math.round(s.missed * tl.piece * 100) / 100, "rattrapage", a);
    else if (k === "extra") { panel = panel === "extra" ? "" : "extra"; render(); }
    else if (k === "panel") { var p = a.getAttribute("data-p"); panel = panel === p ? "" : p; render(); }
    else if (k === "pay") pay();
    else if (k === "declared") { if (confirm(T("confirmDeclared", euro(s.sum)))) S.tl.paid(token, "virement").then(setTl).catch(fail); }
    else if (k === "again") S.tl.renew(token, today()).then(function (j) { panel = ""; setTl(j); }).catch(fail);
    else if (k === "fix") { var i = +a.getAttribute("data-i"); if (confirm(T("confirmFix", euro(tl.pieces[i].m)))) S.tl.fix(token, i).then(setTl).catch(fail); }
    else if (k === "copy") { var inp = el.querySelector(".tl-link"); inp.select(); (navigator.clipboard ? navigator.clipboard.writeText(inp.value) : Promise.reject()).then(function () { L.toast(T("copied")); }, function () { document.execCommand("copy"); L.toast(T("copied")); }); }
    else if (k === "ics") ics();
  }
  function onSubmit(e) {
    var f = e.target;
    if (!box() || !box().contains(f)) return;
    e.preventDefault();
    if (f.id === "tlForm") { if (tl) saveSettings(f); else create(f); }
    else if (f.id === "tlExtra") {
      var v = Number(String(f.elements.m.value).replace(",", "."));
      if (v > 0) { drop(Math.round(v * 100) / 100, "plus", f.querySelector("button")); panel = ""; }
    } else if (f.id === "tlFind") {
      var tel = f.elements.telephone.value.trim(), code = f.elements.code.value.trim(), btn = f.querySelector("[type=submit]");
      if (tel.replace(/\D/g, "").length < 6) { $("tlErr").textContent = T("phoneReq"); return; }
      if (!/^\d{4,6}$/.test(code)) { $("tlErr").textContent = T("codeReq"); return; }
      btn.disabled = true;
      S.tl.find(tel, code).then(function (list) {
        if (list.length === 1) { remember(list[0].t); finding = false; panel = "hist"; load(); }
        else { found = list; render(); }
      }).catch(function (e) { btn.disabled = false; error = e.message; $("tlErr").textContent = e.message; });
    } else if (f.id === "tlProtect") {
      var tp = f.elements.telephone.value.trim(), cp = f.elements.code.value.trim();
      if (tp.replace(/\D/g, "").length < 6) { $("tlErr2").textContent = T("phoneReq"); return; }
      if (!/^\d{4,6}$/.test(cp)) { $("tlErr2").textContent = T("codeReq"); return; }
      S.tl.set(token, { telephone: tp, code: cp }).then(function (j) { setTl(j); L.toast(T("saved")); }).catch(function (e) { $("tlErr2").textContent = e.message; });
    } else if (f.id === "tlMail") {
      S.tl.set(token, { email: f.elements.email.value.trim(), heure: f.elements.heure.value || "08:00" }).then(function (j) { setTl(j); L.toast(T("saved")); }).catch(fail);
    }
  }

  function showTab(name) {
    var jour = name === "jour";
    $("tabDon").hidden = jour; box().hidden = !jour;
    document.body.classList.toggle("tab-jour", jour);
    $("tabBtnDon").setAttribute("aria-selected", String(!jour)); $("tabBtnJour").setAttribute("aria-selected", String(jour));
    try { localStorage.setItem("lagriba.tab", name); } catch (e) { /* privé */ }
    if (jour && token && !tl && !loading) load(); else render();
  }

  window.LagribaDaily = { render: render };
  function boot() {
    L = window.Lagriba; if (!L || !L.site()) return setTimeout(boot, 80);
    S = L.S;
    var q = (location.search.match(/[?&]tirelire=([A-Za-z0-9]{12,32})/) || [])[1];
    if (q) {
      remember(q);
      history.replaceState(null, "", location.pathname + location.search.replace(/[?&]tirelire=[A-Za-z0-9]+/, "").replace(/^&/, "?") + location.hash);
    } else { try { token = localStorage.getItem(KEY); } catch (e) { /* privé */ } }
    document.addEventListener("click", onClick);
    document.addEventListener("submit", onSubmit, true);
    var tab; try { tab = localStorage.getItem("lagriba.tab"); } catch (e) { /* privé */ }
    showTab(q ? "jour" : tab === "jour" ? "jour" : "don");
    if (q && innerWidth <= 900) $("tirelire").scrollIntoView();
  }
  boot();
})();
