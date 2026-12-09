/* Enregistrer un projet : on écrit ou on dicte tout le détail.
   L'appli garde le texte en entier, lui donne un nom et le découpe en étapes (avec Claude quand il est là). */
(() => {
  'use strict';
  const R = window.RDV;
  if (!R) return;
  const esc = R.esc || (s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])));
  const DRAFT = 'rdv.proj.draft';
  let sample = null;
  if (window.claude && typeof window.claude.use === 'function') window.claude.use('sample').then(s => { sample = s; }).catch(() => {});

  const dlg = document.createElement('dialog');
  dlg.id = 'proj-dlg'; dlg.className = 'proj-dlg';
  dlg.innerHTML = `<form class="proj-f" autocomplete="off">
    <div class="proj-head"><h2>Enregistrer un projet</h2><button type="button" class="proj-x" data-pcancel aria-label="Fermer">${R.ic('x')}</button></div>
    <p class="proj-help">Écrivez ou dictez tout : le but, les détails, les personnes, les dates, les prix… Je garde tout et je le découpe en étapes.</p>
    <input name="t" maxlength="80" placeholder="Nom du projet (facultatif)">
    <div class="proj-box"><textarea name="d" rows="9" placeholder="Ex : Refaire la vitrine pour Noël. Il faut des guirlandes, mettre les promos en avant, finir avant le 20…"></textarea>
      <div class="proj-live" hidden></div></div>
    <div class="proj-tools">
      <button type="button" class="btn proj-dict" data-pdict>${R.ic('mic')}<span>Dicter</span></button>
      <button type="button" class="btn" data-psay>${R.ic('speaker')}<span>Écouter</span></button>
      <span class="proj-n"></span>
    </div>
    <div class="proj-act"><button type="button" class="btn" data-pcancel>Annuler</button><button type="submit" class="btn primary" data-psave>Enregistrer le projet</button></div>
  </form>`;
  document.body.append(dlg);
  const f = dlg.querySelector('form'), ta = f.d, live = dlg.querySelector('.proj-live'), nEl = dlg.querySelector('.proj-n');

  const count = () => {
    const w = ta.value.trim() ? ta.value.trim().split(/\s+/).length : 0;
    nEl.textContent = w ? `${w} mot${w > 1 ? 's' : ''}` : '';
    try { localStorage.setItem(DRAFT, JSON.stringify({ t: f.t.value, d: ta.value })); } catch {}
  };
  f.addEventListener('input', count);

  function open() {
    try { const d = JSON.parse(localStorage.getItem(DRAFT) || 'null'); if (d) { f.t.value = d.t || ''; ta.value = d.d || ''; } } catch {}
    count(); setOn(false);
    dlg.showModal();
  }
  function close() { stop(); if (R.stopSpeak) R.stopSpeak(); dlg.close(); }

  // ---------- Dicter (réutilisable : projet et modifications) ----------
  // add(texte) reçoit chaque phrase reconnue, live(texte) le texte en cours, state(on) l'état
  function dictCtl({ add, live, state, hint }) {
    let rec = null, on = false;
    const set = v => { on = v; state(v); };
    function start() {
      if (R.stopSpeak) R.stopSpeak();
      // 1) la dictée de Claude
      if (R.dictate && R.dictate({ partial: t => live(t), final: t => { add(t); live('…'); }, end: () => set(false) })) return set(true);
      // 2) la reconnaissance vocale du téléphone
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SR) {
        try {
          rec = new SR(); rec.lang = 'fr-FR'; rec.interimResults = true; rec.continuous = true;
          rec.onresult = e => {
            let part = '';
            for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) add(r[0].transcript); else part += r[0].transcript; }
            live(part || '…');
          };
          rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { rec = null; set(false); hint(); } };
          rec.onend = () => { rec = null; set(false); };
          rec.start(); return set(true);
        } catch { rec = null; }
      }
      // 3) le micro du clavier
      hint();
    }
    function stop() {
      if (!on) return;
      if (R.dictateStop) R.dictateStop();
      try { if (rec) rec.stop(); } catch {}
      set(false);
    }
    return { toggle: () => (on ? stop() : start()), stop, get on() { return on; } };
  }
  R.dictCtl = dictCtl;

  function setOn(v) {
    const b = dlg.querySelector('[data-pdict]');
    b.classList.toggle('on', v);
    b.innerHTML = R.ic(v ? 'stop' : 'mic') + `<span>${v ? 'Arrêter' : 'Dicter'}</span>`;
    live.hidden = !v; live.textContent = v ? 'Je vous écoute…' : '';
  }
  function add(t) {
    t = String(t || '').trim(); if (!t) return;
    ta.value = (ta.value.trim() ? ta.value.replace(/\s+$/, '') + ' ' : '') + t;
    ta.scrollTop = ta.scrollHeight; count();
  }
  const dc = dictCtl({ add, live: t => { live.textContent = t; }, state: setOn, hint: () => { ta.focus(); R.toast('Touchez le micro du clavier pour dicter'); } });
  const dictate = () => dc.toggle();
  const stop = () => dc.stop();

  // ---------- Enregistrer ----------
  const firstLine = t => {
    const s = t.split(/[.!?\n]/).map(x => x.trim()).find(Boolean) || t;
    const w = s.split(/\s+/).slice(0, 9).join(' ');
    return (w.length > 60 ? w.slice(0, 60) + '…' : w).replace(/^./, c => c.toUpperCase());
  };
  async function aiSplit(title, txt) {
    const today = R.dayKey(new Date());
    const prompt = `Voici un projet que l'utilisateur a écrit ou dicté (il peut y avoir des fautes de dictée). Aujourd'hui : ${today}.
${title ? `Nom donné : « ${title} »\n` : ''}Détail :
"""
${txt.slice(0, 6000)}
"""
Découpe-le en 3 à 10 petites étapes concrètes, dans l'ordre logique, en commençant par la plus simple pour se lancer.
Chaque étape commence par un verbe, en français simple, 80 caractères maximum, et reprend les détails utiles (noms, quantités, prix, lieux).
Réponds uniquement avec ce JSON :
{"titre": "nom court du projet (60 caractères max)", "icone": "🪟", "conseil": "une ou deux phrases : par quoi commencer et pourquoi", "date_limite": "AAAA-MM-JJ si une date de fin est donnée, sinon vide", "etapes": [{"icone": "📞", "t": "Appeler le fournisseur pour les guirlandes", "min": 10, "niveau": 1}]}
"min" = minutes estimées, "niveau" = 1 facile, 2 moyen, 3 difficile.`;
    return Promise.race([sample.json(prompt), new Promise((_, no) => setTimeout(() => no(new Error('lent')), 30000))]);
  }
  async function save(btn) {
    const txt = ta.value.trim();
    let title = f.t.value.trim();
    if (!txt && !title) { ta.focus(); return R.toast('Écrivez ou dictez votre projet'); }
    stop();
    btn.disabled = true; btn.textContent = sample ? 'Je découpe en étapes…' : 'J’enregistre…';
    const base = R.tplFor ? R.tplFor(title || txt) : { steps: [], ic: '' };
    let steps = base.steps, ic = base.ic, advice = '', deadline = '';
    if (sample && txt.length > 15) {
      try {
        const res = await aiSplit(title, txt);
        const list = (Array.isArray(res?.etapes) ? res.etapes : []).map(x => ({ t: String(x?.t || '').trim().slice(0, 140), min: Math.max(0, Math.min(600, Math.round(+x?.min || 0))), lvl: [1, 2, 3].includes(+x?.niveau) ? +x.niveau : 0, ic: window.cleanIcon ? window.cleanIcon(x?.icone) : '', ok: false })).filter(x => x.t);
        if (list.length) steps = list;
        ic = (window.cleanIcon && window.cleanIcon(res?.icone)) || ic;
        advice = String(res?.conseil || '').trim().slice(0, 400);
        if (/^\d{4}-\d{2}-\d{2}$/.test(res?.date_limite || '') && res.date_limite >= R.dayKey(new Date())) deadline = res.date_limite;
        if (!title) title = String(res?.titre || '').trim().slice(0, 80);
      } catch { /* on garde les étapes simples */ }
    }
    if (!title) title = firstLine(txt);
    title = title.replace(/^./, c => c.toUpperCase());
    const id = R.addMemo({ title, notes: txt, ic: ic || window.iconFor(title + ' ' + txt, '📁'), steps, advice, deadline, project: true });
    try { localStorage.removeItem(DRAFT); } catch {}
    f.reset(); count();
    btn.disabled = false; btn.textContent = 'Enregistrer le projet';
    dlg.close();
    if (R.openTask) R.openTask(id);
    R.toast(`Projet enregistré : ${steps.length} étapes. Touchez « Quand ? » pour le prévoir.`);
  }

  dlg.addEventListener('click', e => {
    if (e.target === dlg || e.target.closest('[data-pcancel]')) return close();
    if (e.target.closest('[data-pdict]')) return dictate();
    if (e.target.closest('[data-psay]')) {
      const t = [f.t.value.trim(), ta.value.trim()].filter(Boolean).join('. ');
      return t ? R.speak(t) : R.toast('Rien à lire pour l’instant');
    }
  });
  f.addEventListener('submit', e => { e.preventDefault(); save(dlg.querySelector('[data-psave]')); });
  dlg.addEventListener('cancel', () => stop());

  R.newProject = open;
})();
