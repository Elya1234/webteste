/* Lagrima — site public : tirelire, catalogue, RIB, contact. */
(function () {
  "use strict";
  var S = window.LagrimaStore, U = S.util, esc = U.esc, euro = U.euro;
  var $ = function (id) { return document.getElementById(id); };
  var site = null, total = 0, motif = "", items = [], lbIndex = 0, filter = "Tout";
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var ICON = {
    play: '<svg width="16" height="16" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>',
    copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
    pin: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    phone: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A18 18 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>',
    mail: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
    star: '<svg class="brand-mark" viewBox="0 0 64 64"><path d="M32 6l22 38H10zM32 58L10 20h44z" fill="none" stroke="#e2c172" stroke-width="2.6" stroke-linejoin="round"/></svg>'
  };

  function get(path) { return path.split(".").reduce(function (o, k) { return o == null ? o : o[k]; }, site); }

  /* ---------------- rendu ---------------- */
  function render() {
    document.querySelectorAll("[data-bind]").forEach(function (el) { el.textContent = get(el.getAttribute("data-bind")) || ""; });
    document.title = (site.general.nom || "Lagrima") + " — " + (site.tirelire.titre || "Tirelire");
    $("year").textContent = new Date().getFullYear();
    applyAccent(site.general.accent);

    S.resolve(site.general.fond).then(function (u) { $("heroBg").style.backgroundImage = u ? "url('" + u.replace(/'/g, "%27") + "')" : ""; });
    if (site.general.logo) S.resolve(site.general.logo).then(function (u) { $("brandLogo").innerHTML = '<img class="brand-logo" alt="" src="' + esc(u) + '">'; });
    else $("brandLogo").innerHTML = ICON.star;

    $("ribbon").hidden = !site.infos.annonce;

    renderCoins(); renderMotifs(); renderAbout(); renderGallery(); renderRib(); renderContact(); updateTotal(false);
  }

  function applyAccent(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex || "")) return;
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    var mix = function (t, k) { return "rgb(" + [r, g, b].map(function (c) { return Math.round(c + (t - c) * k); }).join(",") + ")"; };
    var root = document.documentElement.style;
    root.setProperty("--gold", hex);
    root.setProperty("--gold-hi", mix(255, .55));
    root.setProperty("--gold-lo", mix(0, .3));
  }

  function renderCoins() {
    var wrap = $("coins");
    wrap.innerHTML = (site.tirelire.montants || []).map(function (v) {
      v = Number(v); if (!(v > 0)) return "";
      var cls = v < 1 ? "cent" : v <= 2 ? "bi" : "big";
      var label = v < 1 ? Math.round(v * 100) + "<sup>c</sup>" : (v % 1 ? v.toFixed(2).replace(".", ",") : v) + "<sup>€</sup>";
      return '<button class="coin ' + cls + '" type="button" data-v="' + v + '" aria-label="Ajouter ' + esc(euro(v)) + '"><span>' + label + "</span></button>";
    }).join("");
    $("customForm").hidden = site.tirelire.autreMontant === false;
  }

  function renderMotifs() {
    var list = site.tirelire.motifs || [];
    if (list.indexOf(motif) < 0) motif = list[0] || "";
    $("motifs").innerHTML = list.map(function (m) {
      return '<button type="button" class="chip" aria-pressed="' + (m === motif) + '" data-m="' + esc(m) + '">' + esc(m) + "</button>";
    }).join("");
  }

  function renderAbout() {
    $("aboutText").innerHTML = String(site.infos.aPropos || "").split(/\n\s*\n/).filter(Boolean)
      .map(function (p) { return "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>"; }).join("");
    var h = site.infos.horaires || [];
    $("hours").innerHTML = h.length ? h.map(function (r) { return "<li><span>" + esc(r.label) + "</span><b>" + esc(r.valeur) + "</b></li>"; }).join("")
      : '<li><span>Horaires communiqués prochainement</span></li>';
  }

  /* ---------------- catalogue ---------------- */
  function renderGallery() {
    var all = (site.catalogue.medias || []);
    var cats = ["Tout"].concat((site.catalogue.categories || []).filter(function (c) { return all.some(function (m) { return m.categorie === c; }); }));
    if (cats.indexOf(filter) < 0) filter = "Tout";
    $("filters").innerHTML = cats.length > 2 ? cats.map(function (c) {
      return '<button class="filter" type="button" aria-pressed="' + (c === filter) + '" data-f="' + esc(c) + '">' + esc(c) + "</button>";
    }).join("") : "";
    items = all.filter(function (m) { return filter === "Tout" || m.categorie === filter; });
    var g = $("gallery");
    if (!items.length) { g.innerHTML = '<div class="empty">Le catalogue sera bientôt rempli.</div>'; return; }
    g.innerHTML = items.map(function (m, i) {
      var isVid = m.type === "video";
      return '<button class="tile" type="button" data-i="' + i + '" aria-label="' + esc(m.titre || "Ouvrir") + '">' +
        '<span class="tile-media" data-src="' + esc(m.src) + '" data-type="' + esc(m.type) + '"></span>' +
        (isVid ? '<span class="play">' + ICON.play + "</span>" : "") +
        '<span class="tile-cap">' + (m.categorie ? '<span class="tile-cat">' + esc(m.categorie) + "</span>" : "") +
        '<span class="tile-title" style="display:block">' + esc(m.titre || "") + "</span>" +
        (m.texte ? '<span class="tile-text" style="display:block">' + esc(m.texte) + "</span>" : "") + "</span></button>";
    }).join("");
    g.querySelectorAll(".tile-media").forEach(fillThumb);
    observe(g.querySelectorAll(".tile"));
  }

  var PH = '<span class="ph"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/></svg>Image à venir</span>';
  function fillThumb(el) {
    var src = el.getAttribute("data-src"), type = el.getAttribute("data-type");
    if (!src) { el.outerHTML = PH; return; }
    var yt = U.youtube(src), vm = U.vimeo(src);
    if (type === "video" && yt) { el.outerHTML = '<img class="yt-thumb" loading="lazy" alt="" src="https://i.ytimg.com/vi/' + yt + '/hqdefault.jpg">'; return; }
    if (type === "video" && vm) { el.outerHTML = '<span class="yt-thumb" style="display:block;background:radial-gradient(circle at 30% 20%,#23397a,#050a18)"></span>'; return; }
    S.resolve(src).then(function (u) {
      if (!el.parentNode) return;
      if (type === "video") el.outerHTML = '<video muted playsinline preload="metadata" src="' + esc(u) + '#t=0.5"></video>';
      else el.outerHTML = '<img loading="lazy" alt="" src="' + esc(u) + '">';
    });
  }

  function openLightbox(i) {
    lbIndex = (i + items.length) % items.length;
    var m = items[lbIndex], box = $("lbMedia");
    if (!m.src) { if (!$("lightbox").classList.contains("open")) return; box.innerHTML = '<div class="lb-cap"><b>' + esc(m.titre || "") + "</b><span>Image à venir</span></div>"; return; }
    var cap = '<div class="lb-cap"><b>' + esc(m.titre || "") + "</b>" + (m.texte ? "<span>" + esc(m.texte) + "</span>" : "") + "</div>";
    var yt = U.youtube(m.src), vm = U.vimeo(m.src);
    if (m.type === "video" && yt) box.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + yt + '?autoplay=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="Vidéo"></iframe>' + cap;
    else if (m.type === "video" && vm) box.innerHTML = '<iframe src="https://player.vimeo.com/video/' + vm + '?autoplay=1" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="Vidéo"></iframe>' + cap;
    else S.resolve(m.src).then(function (u) {
      box.innerHTML = (m.type === "video" ? '<video controls autoplay playsinline src="' + esc(u) + '"></video>' : '<img alt="' + esc(m.titre || "") + '" src="' + esc(u) + '">') + cap;
    });
    var many = items.length > 1;
    document.querySelector(".lb-prev").hidden = !many; document.querySelector(".lb-next").hidden = !many;
    $("lightbox").classList.add("open"); document.body.style.overflow = "hidden";
  }
  function closeLightbox() { $("lightbox").classList.remove("open"); $("lbMedia").innerHTML = ""; document.body.style.overflow = ""; }

  /* ---------------- RIB & contact ---------------- */
  function ribRow(k, v, mono) {
    if (!v) return "";
    return '<div class="rib-row"><div><div class="k">' + esc(k) + '</div><div class="v' + (mono ? " mono" : "") + '">' + esc(v) + "</div></div>" +
      '<button class="copy" type="button" data-copy="' + esc(v) + '">' + ICON.copy + "Copier</button></div>";
  }
  function renderRib() {
    var r = site.rib;
    $("ribRows").innerHTML = ribRow("Titulaire", r.titulaire) + ribRow("IBAN", r.iban, true) + ribRow("BIC", r.bic, true) +
      ribRow("Référence à indiquer", r.reference) +
      '<button class="btn-dark" type="button" id="copyAll">' + ICON.copy + " Copier toutes les coordonnées</button>";
  }
  function renderContact() {
    var c = site.contact, out = "";
    if (c.adresse) {
      var map = c.carte || ("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(c.adresse));
      out += '<a class="card contact-item" href="' + esc(map) + '" target="_blank" rel="noopener"><span class="contact-ico">' + ICON.pin + '</span><span><div class="k">Adresse</div><div class="v">' + esc(c.adresse) + "</div></span></a>";
    }
    if (c.telephone) out += '<a class="card contact-item" href="tel:' + esc(c.telephone.replace(/[^\d+]/g, "")) + '"><span class="contact-ico">' + ICON.phone + '</span><span><div class="k">Téléphone</div><div class="v">' + esc(c.telephone) + "</div></span></a>";
    if (c.email) out += '<a class="card contact-item" href="mailto:' + esc(c.email) + '"><span class="contact-ico">' + ICON.mail + '</span><span><div class="k">E-mail</div><div class="v">' + esc(c.email) + "</div></span></a>";
    $("contactGrid").innerHTML = out;
    $("contact").hidden = !out;
  }

  /* ---------------- tirelire ---------------- */
  var audio = null;
  function clink(v) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      var t = audio.currentTime, base = v < 1 ? 3200 : v <= 2 ? 2600 : 2100;
      [1, 1.5, 2.76].forEach(function (k, i) {
        var o = audio.createOscillator(), g = audio.createGain();
        o.type = "sine"; o.frequency.value = base * k;
        g.gain.setValueAtTime(0, t + i * .012);
        g.gain.linearRampToValueAtTime(.07 / (i + 1), t + i * .012 + .004);
        g.gain.exponentialRampToValueAtTime(.0001, t + .5 - i * .1);
        o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .55);
      });
    } catch (e) { /* audio non disponible */ }
  }

  function dropCoin(v, from) {
    var slot = $("slot").getBoundingClientRect();
    var a = from.getBoundingClientRect();
    if (reduceMotion || !a.width || slot.bottom < 0 || slot.top > innerHeight) { addAmount(v); return; }
    var c = from.cloneNode(true);
    c.removeAttribute("data-v"); c.setAttribute("aria-hidden", "true"); c.tabIndex = -1;
    Object.assign(c.style, { position: "fixed", left: a.left + "px", top: a.top + "px", margin: 0, zIndex: 80, pointerEvents: "none" });
    document.body.appendChild(c);
    var dx = slot.left + slot.width / 2 - (a.left + a.width / 2), dy = slot.top - (a.top + a.height / 2);
    var anim = c.animate([
      { transform: "translate(0,0) rotateY(0) scale(1)", opacity: 1 },
      { transform: "translate(" + dx * .55 + "px," + (dy - 90) + "px) rotateY(180deg) scale(1.05)", opacity: 1, offset: .55 },
      { transform: "translate(" + dx + "px," + (dy - 8) + "px) rotateY(80deg) scale(.6, .7)", opacity: 1, offset: .85 },
      { transform: "translate(" + dx + "px," + (dy + 14) + "px) rotateY(90deg) scale(.4, .6)", opacity: 0 }
    ], { duration: 820, easing: "cubic-bezier(.45,.05,.4,1)" });
    anim.onfinish = function () { c.remove(); addAmount(v); bump(); };
  }

  function bump() {
    var box = $("box");
    box.classList.remove("bump"); void box.getBoundingClientRect(); box.classList.add("bump");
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

  function addAmount(v) {
    total = Math.round((total + v) * 100) / 100;
    clink(v);
    updateTotal(true);
  }

  var shown = 0, raf = 0;
  function updateTotal(animate) {
    var t = site.tirelire, btn = $("donateBtn");
    btn.disabled = total <= 0;
    btn.textContent = total > 0 ? (t.texteBouton || "Faire mon don") + " · " + euro(total) : "Touchez une pièce pour commencer";
    $("resetBtn").hidden = total <= 0;
    $("taxNote").textContent = total > 0 && t.deductionFiscale ? "Soit " + euro(total * (1 - (Number(t.tauxDeduction) || 0) / 100)) + " après déduction fiscale" : "";
    $("mbTotal").textContent = euro(total);
    try { sessionStorage.setItem("lagrima.total", String(total)); } catch (e) { /* privé */ }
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
    var v = parseFloat(String(s).replace(/\s|€/g, "").replace(",", "."));
    return isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0;
  }

  /* ---------------- fenêtre de don ---------------- */
  function payUrl() {
    var u = site.tirelire.lienPaiement || "";
    if (!u) return "";
    return u.replace(/\{montant\}/g, total.toFixed(2)).replace(/\{montant_centimes\}/g, String(Math.round(total * 100)))
      .replace(/\{motif\}/g, encodeURIComponent(motif)).replace(/\{dedicace\}/g, encodeURIComponent($("dedicace").value.trim()));
  }
  function reference() {
    var parts = [site.rib.reference, motif, $("dedicace").value.trim()].filter(Boolean);
    return parts.join(" – ").slice(0, 140);
  }
  function openDon() {
    if (total <= 0) return;
    var t = site.tirelire;
    $("sheetAmount").textContent = euro(total);
    $("sheetNote").textContent = [motif, $("dedicace").value.trim()].filter(Boolean).join(" · ") +
      (t.deductionFiscale ? (motif ? " · " : "") + "coût réel " + euro(total * (1 - (Number(t.tauxDeduction) || 0) / 100)) : "");
    var url = payUrl(), card = $("optCard");
    card.hidden = !url; if (url) card.href = url;
    var r = site.rib, tb = $("transferBox");
    tb.innerHTML = ribRow("Montant", euro(total).replace("\u00a0", " ")) + ribRow("Titulaire", r.titulaire) + ribRow("IBAN", r.iban, true) + ribRow("BIC", r.bic, true) + ribRow("Référence", reference()) +
      '<p class="hint">Faites le virement depuis votre application bancaire, puis gardez la référence ci-dessus.</p>';
    tb.classList.toggle("show", !url);
    $("thanks").textContent = "";
    $("donModal").classList.add("open"); document.body.style.overflow = "hidden";
    setTimeout(function () { (url ? card : $("optTransfer")).focus(); }, 60);
  }
  function closeDon() { $("donModal").classList.remove("open"); document.body.style.overflow = ""; }

  /* ---------------- divers ---------------- */
  var toastT = 0;
  function toast(msg) { var t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("show"); }, 2200); }
  function copy(text, btn) {
    var done = function () { toast("Copié dans le presse-papiers"); if (btn) { btn.classList.add("ok"); setTimeout(function () { btn.classList.remove("ok"); }, 1400); } };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() { var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (e) { toast("Copie impossible"); } ta.remove(); }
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
    $("coins").addEventListener("click", function (e) { var b = e.target.closest(".coin"); if (b) dropCoin(Number(b.getAttribute("data-v")), b); });
    $("customForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var v = parseAmount($("customAmount").value);
      if (!v) { toast("Indiquez un montant, par exemple 25"); return; }
      if (v > 100000) { toast("Montant trop élevé"); return; }
      $("customAmount").value = ""; dropCoin(v, document.querySelector(".coin.big") || $("donateBtn"));
    });
    $("motifs").addEventListener("click", function (e) {
      var b = e.target.closest(".chip"); if (!b) return;
      motif = b.getAttribute("data-m");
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
    $("optCard").addEventListener("click", function () { $("thanks").textContent = site.tirelire.merci || ""; });
    $("filters").addEventListener("click", function (e) { var b = e.target.closest(".filter"); if (b) { filter = b.getAttribute("data-f"); renderGallery(); } });
    $("gallery").addEventListener("click", function (e) { var t = e.target.closest(".tile"); if (t) openLightbox(Number(t.getAttribute("data-i"))); });
    $("lightbox").addEventListener("click", function (e) {
      var b = e.target.closest("[data-lb]"), a = b && b.getAttribute("data-lb");
      if (a === "close" || e.target === $("lightbox")) closeLightbox();
      else if (a === "prev") openLightbox(lbIndex - 1);
      else if (a === "next") openLightbox(lbIndex + 1);
    });
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-copy]"); if (b) copy(b.getAttribute("data-copy"), b);
      if (e.target.closest("#copyAll")) {
        var r = site.rib; copy(["Titulaire : " + r.titulaire, "IBAN : " + r.iban, "BIC : " + r.bic, r.banque ? "Banque : " + r.banque : "", r.reference ? "Référence : " + r.reference : ""].filter(Boolean).join("\n"), e.target.closest("#copyAll"));
      }
    });
    document.addEventListener("keydown", function (e) {
      if ($("lightbox").classList.contains("open")) {
        if (e.key === "Escape") closeLightbox();
        if (e.key === "ArrowLeft") openLightbox(lbIndex - 1);
        if (e.key === "ArrowRight") openLightbox(lbIndex + 1);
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
    if (io) {
      var mb = new IntersectionObserver(function (es) { $("mobileBar").classList.toggle("show", !es[0].isIntersecting); });
      mb.observe($("donateBtn"));
    }
  }

  S.load().then(function (data) {
    site = data;
    try { total = parseAmount(sessionStorage.getItem("lagrima.total")) || 0; } catch (e) { total = 0; }
    render(); bind();
    observe(document.querySelectorAll(".reveal"));
  }).catch(function (e) {
    document.body.insertAdjacentHTML("afterbegin", '<p style="padding:20px;color:#900">Impossible de charger le site : ' + esc(e.message) + "</p>");
  }).then(function () { setTimeout(function () { $("loader").classList.add("done"); }, 250); });
})();
