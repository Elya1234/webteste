/* 🎙️ Assistant vocal : on parle à l'appli, elle répond à voix haute et agit
   (ouvrir une tâche, en ajouter une, planifier, cocher, montrer le planning, ouvrir le bon site).
   Les demandes simples sont traitées tout de suite, le reste est envoyé à Claude (version claude.ai). */
(() => {
  'use strict';
  const R = window.RDV;
  const { esc, dayKey, startOfDay, addDays, toast } = R;
  const $ = s => document.querySelector(s);
  const fab = $('#mic-fab'), sheet = $('#voice'), log = $('#v-log'), input = $('#v-in'), micBtn = $('#v-mic');
  if (!fab || !sheet) return;

  const norm = t => (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim();
  let sample = null, dict = null, busy = false, listening = false, heard = '';
  let ext = null; // dictée prêtée à une autre fenêtre (ex. Enregistrer un projet)
  // Dictée pour les autres écrans : à appeler directement depuis un clic
  R.dictate = cb => { if (!dict || listening) return false; ext = cb; dict.start().catch(() => { ext = null; cb.end(true); }); return true; };
  R.dictateStop = () => { try { if (dict && ext) dict.stop(); } catch {} };
  let history = []; // [{who:'moi'|'claude', t}]
  let autoRead = (() => { try { return localStorage.getItem('rdv.voice.read') !== '0'; } catch { return true; } })();

  if (window.claude && typeof window.claude.use === 'function') {
    window.claude.use('sample').then(s => { sample = s; }).catch(() => {});
    window.claude.use('dictation').then(d => {
      dict = d; if (!d) return;
      d.onPartial(({ text }) => { if (ext) return ext.partial(text); if (listening) showPartial(heard + ' ' + text); });
      d.onFinal(({ text }) => { if (ext) return ext.final(text); heard = (heard + ' ' + text).trim(); showPartial(heard); });
      d.onState(({ state }) => { if (state === 'idle' && ext) { const x = ext; ext = null; return x.end(); } if (state === 'idle' && listening) endListen(); });
    }).catch(() => {});
  }

  // ---------- Ouvrir / fermer ----------
  function openSheet() {
    sheet.hidden = false; document.body.classList.add('voice-open');
    if (!log.children.length) hello();
  }
  function closeSheet() { stopListen(true); sheet.hidden = true; document.body.classList.remove('voice-open'); }
  function hello() {
    const first = R.taskOrder ? R.taskOrder()[0] : null;
    bubble('claude', `Bonjour 👋 Je vous écoute. Vous pouvez dire par exemple :
« Qu'est-ce que je fais maintenant ? »
« Ajoute une tâche : appeler le plombier demain à 10h »
« Trouve-moi un dentiste à côté de chez moi »${first ? `\n\n👉 Pour l'instant, je vous conseille : ${first.title}.` : ''}`);
  }
  fab.addEventListener('click', () => { openSheet(); listen(); });
  $('#v-close').addEventListener('click', closeSheet);
  sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
  const readBtn = $('#v-read');
  const showRead = () => { readBtn.textContent = autoRead ? '🔊 Voix : oui' : '🔇 Voix : non'; };
  readBtn.addEventListener('click', () => { autoRead = !autoRead; try { localStorage.setItem('rdv.voice.read', autoRead ? '1' : '0'); } catch {} showRead(); });
  showRead();

  // ---------- Écouter ----------
  let rec = null;
  function listen() {
    if (listening) return endListen();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    heard = ''; listening = true; micState();
    // 1) dictée de Claude (Chrome, appli bureau)
    if (dict) {
      dict.start().catch(e => {
        listening = false; micState();
        if (e && e.code === 'not_granted') { dict = null; typeHint(); } else typeHint();
      });
      return;
    }
    // 2) reconnaissance vocale du navigateur
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      try {
        rec = new SR(); rec.lang = 'fr-FR'; rec.interimResults = true; rec.continuous = false;
        rec.onresult = e => { let fin = '', part = ''; for (const r of e.results) (r.isFinal ? (fin += r[0].transcript) : (part += r[0].transcript)); heard = fin.trim() || heard; showPartial((fin + ' ' + part).trim()); if (fin) heard = fin.trim(); };
        rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { rec = null; listening = false; micState(); typeHint(); } };
        rec.onend = () => { if (listening) endListen(); };
        rec.start(); return;
      } catch { rec = null; }
    }
    // 3) le micro du clavier
    listening = false; micState(); typeHint();
  }
  function typeHint() {
    input.focus();
    showPartial('');
    toast('Touchez le 🎤 du clavier pour dicter, puis ➤');
  }
  async function stopListen(silent) {
    if (!listening) return;
    listening = false; micState();
    try { if (dict) await dict.stop(); } catch {}
    try { if (rec) rec.stop(); } catch {}
    if (silent) { heard = ''; showPartial(''); }
  }
  async function endListen() {
    const was = listening;
    listening = false; micState();
    try { if (dict && was) await dict.stop(); } catch {}
    const t = heard.trim(); heard = ''; showPartial('');
    if (t) send(t);
  }
  function micState() {
    micBtn.classList.toggle('on', listening); fab.classList.toggle('on', listening); const dm = document.getElementById('dock-mic'); if (dm) dm.classList.toggle('on', listening);
    micBtn.innerHTML = R.ic ? R.ic(listening ? 'stop' : 'mic') : (listening ? '⏹️' : '🎙️');
    $('#v-status').textContent = listening ? '🔴 Je vous écoute… touchez ⏹️ quand vous avez fini' : busy ? '⏳ Je réfléchis…' : '';
  }
  function showPartial(t) { const p = $('#v-partial'); p.textContent = t; p.hidden = !t; }
  micBtn.addEventListener('click', listen);

  // ---------- Conversation ----------
  function bubble(who, text, extra) {
    const d = document.createElement('div');
    d.className = 'msg ' + who;
    d.textContent = text;
    if (extra) d.append(extra);
    log.append(d); d.scrollIntoView({ block: 'end', behavior: 'smooth' });
    return d;
  }
  function linkBtn(url, label) {
    const a = document.createElement('a');
    a.className = 'app-btn v-link'; a.href = url; a.target = '_blank'; a.rel = 'noopener';
    a.style.setProperty('--ac', '#4f46e5'); a.textContent = '🔗 ' + (label || 'Ouvrir la page') + ' ↗';
    return a;
  }
  function say(t) { if (autoRead && t) R.speak(t.length > 600 ? t.slice(0, 600) : t); }

  $('#v-form').addEventListener('submit', e => { e.preventDefault(); const t = input.value.trim(); if (t) { input.value = ''; send(t); } });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#v-form').requestSubmit(); } });
  $('#v-chips').addEventListener('click', e => { const c = e.target.closest('[data-vq]'); if (c) send(c.dataset.vq); });

  // ---------- Trouver une tâche par son nom ----------
  const tasks = () => (R.getMemos ? R.getMemos() : []).filter(m => !m.done);
  function findTask(q) {
    const words = norm(q).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !/^(les|des|une|pour|avec|tache|faire|la|le|de|du|ouvre|montre|lance|coche|finis|termine|planifie)$/.test(w));
    let best = null, score = 0;
    for (const m of tasks()) {
      const t = norm(m.title + ' ' + (m.notes || ''));
      const s = words.reduce((n, w) => n + (t.includes(w) ? w.length : 0), 0);
      if (s > score) { score = s; best = m; }
    }
    return best;
  }
  const iso = d => dayKey(d);
  function dayFrom(t) {
    const n = norm(t), now = startOfDay(new Date());
    if (/apres.?demain/.test(n)) return iso(addDays(now, 2));
    if (/demain/.test(n)) return iso(addDays(now, 1));
    if (/aujourd/.test(n)) return iso(now);
    const days = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
    for (let i = 0; i < 7; i++) if (n.includes(days[i])) { let d = addDays(now, 1); while (d.getDay() !== i) d = addDays(d, 1); return iso(d); }
    return null;
  }

  // Ce qu'on peut faire tout de suite, sans attendre Claude
  function quick(t) {
    const n = norm(t);
    if (/(par quoi|qu.?est.?ce que je (fais|dois)|je fais quoi|quoi faire|maintenant|je commence)/.test(n) && !/ajout/.test(n)) {
      const list = R.taskOrder ? R.taskOrder() : [];
      if (!list.length) return { t: 'Vous n’avez plus de tâche. Bravo !' };
      const m = list[0], nx = m.steps.find(s => !s.ok);
      R.openTask && R.openTask(m.id);
      return { nav: true, t: `Commencez par « ${m.title} » : ${R.whyTask(m)}.${nx ? ` Première étape : ${nx.t}.` : ''} Je vous ai ouvert la tâche.` };
    }
    if (/^(organise|range|planifie) (ma|la) semaine/.test(n)) { R.organise(); return { t: 'C’est fait : vos tâches sont rangées du lundi au vendredi.' }; }
    if (/(planning|programme|agenda|journee)/.test(n) && !/ajout/.test(n)) {
      const k = dayFrom(n) || iso(new Date());
      closeSheet(); R.showDay(k); R.speakDay();
      return { t: 'Voici votre planning.', silent: true };
    }
    if (/^(ouvre|ouvrir|montre|affiche)\b/.test(n)) {
      const m = findTask(n);
      if (m) { closeSheet(); R.openTask(m.id); return { t: `J’ouvre « ${m.title} ».` }; }
    }
    return null;
  }

  // ---------- Claude ----------
  function context() {
    const now = new Date();
    const list = (R.taskOrder ? R.taskOrder() : tasks()).map((m, i) => `${i + 1}. ${m.title}${m.planDay ? ` — prévue le ${m.planDay} à ${m.planTime || '10:00'}` : ' — pas encore planifiée'}${m.startedAt ? ' — commencée' : ''} — reste : ${m.steps.filter(s => !s.ok).map(s => s.t).join(' ; ') || 'rien'}`);
    const rdv = (R.getItems ? R.getItems() : []).filter(it => it.start && !it.done && it.start.slice(0, 10) >= iso(now)).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 12).map(it => `- ${it.start.replace('T', ' à ')} : ${it.title}${it.place ? ' (' + it.place + ')' : ''}`);
    return `Tu es l'assistant vocal de l'appli « Mes Rendez-vous » d'une personne qui veut aller vite et simplement.
Nous sommes le ${now.toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })} (aujourd'hui = ${iso(now)}).
Elle ne travaille pas le samedi ni le dimanche.
Ses tâches, dans l'ordre conseillé :
${list.join('\n') || 'aucune'}
Ses rendez-vous à venir :
${rdv.join('\n') || 'aucun'}

Règles :
- Réponds en français, TRÈS court (1 à 3 phrases simples) : ta réponse est lue à voix haute.
- Si elle demande d'écrire quelque chose (message, e-mail, liste, devis, texte), écris-le en entier, prêt à copier.
- Quand elle demande d'agir dans l'appli, utilise les outils (ouvrir, ajouter, planifier, cocher, terminer, minuteur, planning) puis dis en une phrase ce que tu as fait.
- Pour une recherche (médecin, magasin, produit, démarche, adresse), réponds et utilise ouvrir_lien avec une adresse https utile (Doctolib, Google Maps, AliExpress, service-public.fr, ameli.fr…).
- Pas de markdown (pas d'astérisques ni de titres).`;
  }
  const S = (props, req) => ({ type: 'object', properties: props, required: req || Object.keys(props) });
  const str = d => ({ type: 'string', description: d });
  let lastLinks = [], navigated = false;
  const goTo = fn => { navigated = true; fn(); };
  const TOOLS = [
    { name: 'ouvrir_tache', description: 'Ouvre la page d’une tâche existante.', inputSchema: S({ titre: str('nom ou mots de la tâche') }),
      execute: ({ titre }) => { const m = findTask(titre); if (!m) throw new Error('tâche introuvable'); goTo(() => R.openTask(m.id)); return { ok: true, tache: m.title }; } },
    { name: 'ajouter_tache', description: 'Ajoute une nouvelle tâche avec des étapes courtes, et la planifie si un jour est donné.',
      inputSchema: S({ titre: str('titre court'), etapes: { type: 'array', items: { type: 'string' }, description: '2 à 5 étapes très courtes' }, jour: str('YYYY-MM-DD, facultatif'), heure: str('HH:MM, facultatif') }, ['titre', 'etapes']),
      execute: ({ titre, etapes, jour, heure }) => {
        const steps = (Array.isArray(etapes) ? etapes : []).slice(0, 8).map(t => ({ t: String(t).slice(0, 120), ok: false, min: 15, lvl: 1 }));
        const id = R.addMemo({ title: String(titre).slice(0, 120), ic: window.iconFor(titre, '📌'), steps });
        if (jour && /^\d{4}-\d{2}-\d{2}$/.test(jour)) R.planTask(id, jour, /^\d{2}:\d{2}$/.test(heure || '') ? heure : '10:00');
        goTo(() => R.openTask(id)); return { ok: true };
      } },
    { name: 'planifier_tache', description: 'Choisit le jour et l’heure où faire une tâche (un rappel sonnera).', inputSchema: S({ titre: str('nom de la tâche'), jour: str('YYYY-MM-DD'), heure: str('HH:MM') }),
      execute: ({ titre, jour, heure }) => { const m = findTask(titre); if (!m) throw new Error('tâche introuvable'); R.planTask(m.id, jour, heure); return { ok: true, tache: m.title }; } },
    { name: 'cocher_etape', description: 'Marque comme faite la prochaine étape d’une tâche (ou celle qui ressemble au texte donné).', inputSchema: S({ titre: str('nom de la tâche'), etape: str('texte de l’étape, facultatif') }, ['titre']),
      execute: ({ titre, etape }) => {
        const m = findTask(titre); if (!m) throw new Error('tâche introuvable');
        let i = -1; if (etape) { const e = norm(etape); i = m.steps.findIndex(s => !s.ok && norm(s.t).includes(e.split(' ').find(w => w.length > 3) || e)); }
        if (i < 0) i = m.steps.findIndex(s => !s.ok); if (i < 0) return { ok: true, info: 'déjà tout fait' };
        R.tickStep(m.id, i); return { ok: true, etape: m.steps[i].t };
      } },
    { name: 'terminer_tache', description: 'Marque toute une tâche comme terminée.', inputSchema: S({ titre: str('nom de la tâche') }),
      execute: ({ titre }) => { const m = findTask(titre); if (!m) throw new Error('tâche introuvable'); R.completeMemo(m.id); return { ok: true, tache: m.title }; } },
    { name: 'lancer_minuteur', description: 'Ouvre la tâche et lance le minuteur sur la prochaine étape.', inputSchema: S({ titre: str('nom de la tâche') }),
      execute: ({ titre }) => { const m = findTask(titre); if (!m) throw new Error('tâche introuvable'); goTo(() => R.startTaskTimer(m.id)); return { ok: true }; } },
    { name: 'montrer_planning', description: 'Affiche le planning d’un jour.', inputSchema: S({ jour: str('YYYY-MM-DD') }),
      execute: ({ jour }) => { closeSheet(); R.showDay(jour); return { ok: true }; } },
    { name: 'organiser_semaine', description: 'Range automatiquement les tâches sans date du lundi au vendredi.', inputSchema: S({}),
      execute: () => { R.organise(); return { ok: true }; } },
    { name: 'nouveau_rendez_vous', description: 'Prépare un rendez-vous (la personne vérifie puis enregistre).', inputSchema: S({ titre: str('titre'), jour: str('YYYY-MM-DD'), heure: str('HH:MM, facultatif'), avec: str('personne, facultatif') }, ['titre', 'jour']),
      execute: ({ titre, jour, heure, avec }) => { closeSheet(); R.newItem({ title: titre, date: jour, time: heure || '', person: avec || '' }); return { ok: true, info: 'formulaire ouvert, la personne doit toucher Enregistrer' }; } },
    { name: 'ouvrir_lien', description: 'Montre un bouton pour ouvrir une page web utile (recherche, site officiel…).', inputSchema: S({ url: str('adresse https'), titre: str('texte court du bouton') }),
      execute: ({ url, titre }) => { if (!/^https:\/\//.test(url || '')) throw new Error('adresse https seulement'); lastLinks.push({ url, titre }); return { ok: true }; } },
  ];

  async function send(text) {
    if (busy) return;
    openSheet();
    bubble('moi', text);
    history.push({ who: 'moi', t: text });
    const q = quick(text);
    if (q) { bubble('claude', q.t); history.push({ who: 'claude', t: q.t }); if (!q.silent) say(q.t); if (q.nav) setTimeout(closeSheet, 1400); return; }
    if (!sample) {
      const u = 'https://claude.ai/new?q=' + encodeURIComponent(text);
      bubble('claude', 'Je ne peux pas joindre Claude ici. Ouvrez-le avec votre question :', linkBtn(u, 'Demander à Claude'));
      return;
    }
    busy = true; micState(); lastLinks = []; navigated = false;
    const b = bubble('claude', '⏳');
    const convo = history.slice(-10).map(h => ({ role: h.who === 'moi' ? 'user' : 'assistant', content: h.t }));
    while (convo.length && convo[0].role !== 'user') convo.shift();
    convo[0] = { role: 'user', content: context() + '\n\nPremière demande : ' + convo[0].content };
    try {
      const res = await sample(convo, { tools: TOOLS, modelTier: 'quick', cache: false, onText: ({ text }) => { if (text) { b.textContent = text; b.scrollIntoView({ block: 'end' }); } } });
      const out = String(res && res.text || '').trim() || 'C’est fait.';
      b.textContent = out;
      for (const l of lastLinks) b.append(linkBtn(l.url, l.titre));
      history.push({ who: 'claude', t: out });
      say(out);
      if (navigated && !lastLinks.length) setTimeout(closeSheet, 1400);
    } catch (e) {
      const c = e && e.code;
      b.textContent = c === 'rate_limited' ? 'Claude est très demandé, réessayez dans un moment.' : c === 'not_granted' ? 'Il faut autoriser Claude pour que je puisse répondre.' : 'Je n’ai pas pu répondre, réessayez.';
      if (c === 'not_granted') sample = null;
    } finally { busy = false; micState(); }
  }
  R.voiceSend = send;
})();
