/* 🧭 Le conseiller : regarde les rendez-vous et les tâches, et dit simplement
   ce qui manque, ce qu'on peut faire maintenant et ce qu'il vaut mieux éviter.
   Fonctionne sans IA (règles simples). Sur claude.ai, Claude peut ajouter son avis. */
(() => {
  'use strict';
  const R = window.RDV;
  const { esc, dayKey, startOfDay, addDays, toast } = R;
  const $ = s => document.querySelector(s);
  const HIDE_KEY = 'rdv.coach.hide', AI_KEY = 'rdv.coach.ai';
  const SHOW = 3;
  const KIND = {
    manque: { label: 'Il manque', cls: 'k-miss' },
    faire:  { label: 'Vous pouvez', cls: 'k-do' },
    eviter: { label: 'À éviter', cls: 'k-avoid' },
    conseil:{ label: 'Conseil', cls: 'k-tip' },
    urgent: { label: 'Urgent', cls: 'k-avoid' },
  };

  let expanded = false;
  const today = () => dayKey(new Date());
  function hidden() {
    try { const h = JSON.parse(localStorage.getItem(HIDE_KEY)) || {}; const t = today(); for (const k in h) if (h[k] !== t) delete h[k]; return h; } catch { return {}; }
  }
  function hide(id) { const h = hidden(); h[id] = today(); try { localStorage.setItem(HIDE_KEY, JSON.stringify(h)); } catch {} }

  const startOf = it => { const [d, t] = it.start.split('T'); const [y, mo, da] = d.split('-').map(Number); const [h, mi] = (t || '00:00').split(':').map(Number); return new Date(y, mo - 1, da, h || 0, mi || 0); };
  const hasTime = it => /T\d{2}:\d{2}/.test(it.start);
  const hhmm = d => d.getHours() + 'h' + (d.getMinutes() ? String(d.getMinutes()).padStart(2, '0') : '');
  const dayWord = d => { const n = Math.round((startOfDay(d) - startOfDay(new Date())) / 864e5); return n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : d.toLocaleDateString('fr-FR', { weekday: 'long' }); };
  const parseDay = k => { const [y, mo, d] = k.split('-').map(Number); return new Date(y, mo - 1, d); };
  const daysLeft = m => m.deadline ? Math.round((parseDay(m.deadline) - startOfDay(new Date())) / 864e5) : null;
  const icon = (t, f) => window.iconFor(t, f);
  const fmtMin = n => n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ' ' + String(n % 60).padStart(2, '0') : ''}`;

  // ---------- Les règles ----------
  function analyse() {
    const now = new Date();
    const items = (R.getItems ? R.getItems() : []).filter(it => !it.done && it.start);
    const memos = (R.getMemos ? R.getMemos() : []).filter(m => !m.done);
    const soon = items.filter(it => { const s = startOf(it); return s >= startOfDay(now) && s < addDays(startOfDay(now), 8); }).sort((a, b) => startOf(a) - startOf(b));
    const out = [];
    const add = (prio, kind, id, ic, html, act) => out.push({ prio, kind, id, ic, html, act });

    // Rendez-vous très proche : partir à l'heure
    for (const it of soon) {
      const mins = Math.round((startOf(it) - now) / 6e4);
      if (hasTime(it) && mins > 0 && mins <= 120)
        add(100, 'faire', 'go:' + it.id, '🚶', `vous préparer : <b>${esc(it.title)}</b> dans ${fmtMin(mins)}.`, { t: 'Voir', rdv: it.id });
    }
    // Rendez-vous qui se chevauchent
    for (let i = 0; i < soon.length; i++) for (let j = i + 1; j < soon.length; j++) {
      const a = soon[i], b = soon[j];
      if (!hasTime(a) || !hasTime(b)) continue;
      const aEnd = new Date(startOf(a).getTime() + (a.duration || 60) * 6e4);
      if (startOf(b) < aEnd && startOf(a) <= startOf(b) && startOf(a).toDateString() === startOf(b).toDateString())
        add(95, 'eviter', `clash:${a.id}:${b.id}`, '⚠️', `<b>${esc(a.title)}</b> et <b>${esc(b.title)}</b> en même temps ${dayWord(startOf(a))}.`, { t: 'Ouvrir', rdv: b.id });
    }
    // Tâches en retard
    for (const m of memos) {
      const d = daysLeft(m), nx = m.steps.find(s => !s.ok);
      if (d !== null && d < 0)
        add(90, 'urgent', 'late:' + m.id, '⏰', `<b>${esc(m.title)}</b> est en retard.${nx ? ` Faites juste « ${esc(nx.t)} ».` : ''}`, { t: 'Ouvrir', memo: m.id });
    }
    // Limite proche avec beaucoup à faire
    for (const m of memos) {
      const d = daysLeft(m), rest = m.steps.filter(s => !s.ok);
      if (d === null || d < 0 || d > 2 || !rest.length) continue;
      const tot = rest.reduce((n, s) => n + (s.min || 0), 0);
      add(85, 'faire', 'rush:' + m.id, icon(m.title, '📌'), `commencer « ${esc(rest[0].t)} » : <b>${esc(m.title)}</b> est pour ${d === 0 ? 'aujourd’hui' : d === 1 ? 'demain' : 'dans 2 jours'}${tot ? ` (~${fmtMin(tot)} en tout)` : ''}.`, { t: 'Ouvrir', memo: m.id });
    }
    // Rendez-vous proche sans adresse ou sans heure
    for (const it of soon) {
      const n = Math.round((startOfDay(startOf(it)) - startOfDay(now)) / 864e5);
      if (n > 2 || startOf(it) < now) continue;
      if (!hasTime(it)) add(80, 'manque', 'notime:' + it.id, '🕑', `l’<b>heure</b> de « ${esc(it.title)} » (${dayWord(startOf(it))}).`, { t: 'Ajouter', rdv: it.id });
      else if (!it.place) add(60, 'manque', 'noplace:' + it.id, '📍', `l’<b>adresse</b> de « ${esc(it.title)} » (${dayWord(startOf(it))}).`, { t: 'Ajouter', rdv: it.id });
    }
    // Tâche sans étapes
    for (const m of memos) if (!m.steps.length)
      add(75, 'manque', 'nosteps:' + m.id, '🧩', `des <b>étapes</b> pour « ${esc(m.title)} ».`, { t: 'Découper', memo: m.id });
    // Commencer par le difficile : à éviter
    for (const m of memos) {
      const rest = m.steps.filter(s => !s.ok);
      if (rest.length > 1 && rest[0].lvl === 3 && rest.some(s => s.lvl === 1))
        add(55, 'eviter', 'hard:' + m.id, '🔴', `de commencer « ${esc(m.title)} » par le plus <b>difficile</b>.`, { t: 'Ranger', memo: m.id });
      else if (rest[0] && (rest[0].min || 0) >= 120)
        add(50, 'conseil', 'big:' + m.id, '✂️', `coupez en deux « ${esc(rest[0].t)} » (${fmtMin(rest[0].min)}).`, { t: 'Ouvrir', memo: m.id });
    }
    // Journée trop chargée
    const perDay = {};
    for (const it of soon) { const k = dayKey(startOf(it)); perDay[k] = (perDay[k] || 0) + 1; }
    for (const k in perDay) if (perDay[k] >= 4)
      add(45, 'eviter', 'busy:' + k, '📅', `d’ajouter un rendez-vous ${dayWord(parseDay(k))} : déjà <b>${perDay[k]}</b>.`, null);
    // Petite victoire : temps libre + étape rapide
    const quick = memos.flatMap(m => { const s = m.steps.find(x => !x.ok); return s && (s.lvl === 1 || (s.min && s.min <= 20)) ? [{ m, s }] : []; })[0];
    if (quick) {
      const next = items.map(startOf).filter(d => d > now && d.toDateString() === now.toDateString()).sort((a, b) => a - b)[0];
      const free = next ? Math.round((next - now) / 6e4) : null;
      const room = free === null || free >= (quick.s.min || 15) + 10;
      // seulement avant un rendez-vous : sinon « Mes tâches » le montre déjà
      if (next && room && now.getHours() >= 7 && now.getHours() < 21)
        add(40, 'faire', 'quick:' + quick.m.id, quick.s.ic || icon(quick.s.t, '⚡'), `faire « ${esc(quick.s.t)} »${quick.s.min ? ` (${fmtMin(quick.s.min)})` : ''}${next ? ` avant ${hhmm(next)}` : ''}.`, { t: 'Y aller', memo: quick.m.id });
    }
    // Tâche sans date limite (créée depuis plus de 3 jours)
    for (const m of memos) if (!m.deadline && m.created && Date.now() - m.created > 3 * 864e5)
      add(30, 'manque', 'nodl:' + m.id, '📆', `une <b>date limite</b> pour « ${esc(m.title)} ».`, { t: 'Ajouter', memo: m.id });

    const h = hidden();
    return out.filter(a => !h[a.id]).sort((a, b) => b.prio - a.prio);
  }

  // ---------- Avis de Claude (claude.ai seulement) ----------
  let sample = null, thinking = false;
  if (window.claude && typeof window.claude.use === 'function')
    window.claude.use('sample').then(fn => { sample = fn; render(); }).catch(() => {});
  function aiSaved() { try { const a = JSON.parse(localStorage.getItem(AI_KEY)); return a && a.day === today() ? a.list : []; } catch { return []; } }
  async function askClaude() {
    if (!sample || thinking) return;
    thinking = true; render();
    const now = new Date();
    const items = R.getItems().filter(it => !it.done && it.start && startOf(it) >= startOfDay(now) && startOf(it) < addDays(startOfDay(now), 8))
      .sort((a, b) => startOf(a) - startOf(b)).slice(0, 15)
      .map(it => `- ${it.start.replace('T', ' ')} : ${it.title}${it.place ? ' @ ' + it.place : ''}`);
    const memos = R.getMemos().filter(m => !m.done).slice(0, 12)
      .map(m => `- ${m.title}${m.deadline ? ' (limite ' + m.deadline + ')' : ''} : ${m.steps.filter(s => !s.ok).map(s => s.t).join(' ; ') || 'pas d’étapes'}`);
    const prompt = `Tu es le conseiller d'une personne qui veut des conseils très simples, sans avoir à lire beaucoup.
Nous sommes le ${now.toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.
Ses rendez-vous des 7 prochains jours :
${items.join('\n') || 'aucun'}
Ses tâches en cours et les étapes qui restent :
${memos.join('\n') || 'aucune'}

Donne 2 à 4 conseils utiles et concrets : ce qui manque, ce qu'elle peut faire maintenant, ce qu'il vaut mieux éviter.
Ne dis pas qu'il manque quelque chose si ce n'est pas vrai. Pas de banalités.
Chaque conseil : une phrase courte (90 caractères maximum), en français simple, en vouvoyant la personne.
Réponds uniquement avec ce JSON :
{"conseils": [{"icone": "📞", "type": "faire", "texte": "Appelez le garage ce matin, il ferme à 12h"}]}
"type" = "manque", "faire", "eviter" ou "conseil". "icone" = UN emoji qui représente la chose.`;
    try {
      const res = await sample.json(prompt);
      const list = (Array.isArray(res?.conseils) ? res.conseils : []).slice(0, 4)
        .map(c => ({ kind: KIND[c?.type] ? c.type : 'conseil', ic: window.cleanIcon(c?.icone) || '✨', text: String(c?.texte || '').trim().slice(0, 140) }))
        .filter(c => c.text);
      if (!list.length) throw { code: 'empty' };
      try { localStorage.setItem(AI_KEY, JSON.stringify({ day: today(), list })); } catch {}
      expanded = true;
      toast('✨ Claude a donné son avis');
    } catch (e) {
      const c = e && e.code;
      if (c === 'rate_limited') toast('Claude est très demandé, réessayez dans un moment');
      else if (c !== 'cancelled') toast('Claude n’a pas pu répondre, réessayez');
    } finally { thinking = false; render(); }
  }

  // ---------- Affichage ----------
  function render() {
    const box = $('#coach'); if (!box) return;
    const rules = analyse();
    const ai = aiSaved().map((c, i) => ({ kind: c.kind, id: 'ai:' + i, ic: c.ic, html: esc(c.text), ai: true }));
    const all = [...ai, ...rules];
    const list = expanded ? all : all.slice(0, SHOW);
    const aiBtn = sample ? `<button class="link coach-ai" data-cai ${thinking ? 'disabled' : ''}>${thinking ? '⏳ Claude réfléchit…' : '✨ Avis de Claude'}</button>` : '';
    if (!all.length) {
      box.className = 'coach calm';
      box.innerHTML = `<div class="coach-head"><strong>🧭 Rien ne manque</strong><span class="muted">tout est en ordre 👍</span>${aiBtn}</div>`;
      return;
    }
    box.className = 'coach';
    box.innerHTML = `<div class="coach-head"><strong>🧭 Conseiller</strong><button class="speak" data-cspeak aria-label="Écouter">🔊</button>${aiBtn}</div>` +
      list.map(a => `<div class="coach-item ${KIND[a.kind].cls}${a.act ? ' go' : ''}" ${a.act ? (a.act.memo ? `data-cmemo="${a.act.memo}"` : `data-crdv="${a.act.rdv}"`) : ''}>
        <span class="coach-ic">${a.ic}</span>
        <div class="coach-txt"><span class="coach-k">${a.ai ? '✨ Claude' : KIND[a.kind].label}</span> ${a.html}</div>
        ${a.act ? '<span class="coach-go" aria-hidden="true">›</span>' : ''}
        ${a.ai ? '' : `<button class="coach-x" data-chide="${esc(a.id)}" aria-label="Masquer pour aujourd’hui">✕</button>`}
      </div>`).join('') +
      (all.length > SHOW ? `<button class="link coach-more" data-cmore>${expanded ? 'Moins ▲' : `+ ${all.length - SHOW} autre${all.length - SHOW > 1 ? 's' : ''} ▼`}</button>` : '');
  }

  $('#coach').addEventListener('click', e => {
    const t = e.target;
    if (t.closest('[data-cai]')) return askClaude();
    if (t.closest('[data-cmore]')) { expanded = !expanded; return render(); }
    const x = t.closest('[data-chide]');
    if (x) { const row = x.closest('.coach-item'); row.classList.add('leaving'); setTimeout(() => { hide(x.dataset.chide); render(); }, 250); return; }
    const m = t.closest('[data-cmemo]'); if (m) return R.openMemo(m.dataset.cmemo);
    const r = t.closest('[data-crdv]'); if (r) return R.openItem(r.dataset.crdv);
    if (t.closest('[data-cspeak]')) {
      const rows = [...document.querySelectorAll('#coach .coach-item')].map(el => el.querySelector('.coach-txt').textContent.replace(/\s+/g, ' ').trim());
      R.speak(rows.join('. '));
    }
  });

  R.coach = render;
  render();
  setInterval(render, 60000); // « dans 45 min », « libre jusqu’à… » restent justes
})();
