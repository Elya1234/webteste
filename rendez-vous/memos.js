/* Pense-bêtes : des choses à faire, avec pourquoi / détails, une date limite,
   et un rappel chaque jour de ce qu'il reste tant que ce n'est pas fini. */
(() => {
  'use strict';
  const R = window.RDV;
  const { esc, pad, dayKey, fmtDay, startOfDay, addDays, uid, notify, toast } = R;
  const $ = s => document.querySelector(s);
  const KEY = 'rdv.memos.v1';
  const COLORS = { late: '#dc2626', today: '#dc2626', soon: '#d97706', ok: '#4f46e5', none: '#7c3aed', done: '#16a34a' };

  let memos = load();
  let mview = 'open';
  let editingId = null;

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(memos)); } catch {}
    for (const fn of R.savers) fn('memos', memos);
  }
  function save() { persist(); render(); }

  const remaining = m => m.steps.filter(s => !s.ok);
  const LVL = { 1: '🟢', 2: '🟡', 3: '🔴' };
  const LVL_TXT = { 1: 'facile', 2: 'moyen', 3: 'difficile' };
  const fmtMin = n => !n ? '' : n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ' ' + String(n % 60).padStart(2, '0') : ''}`;
  const stepMeta = s => [s.lvl ? LVL[s.lvl] : '', fmtMin(s.min)].filter(Boolean).join(' ');
  const nextStep = m => m.steps.find(s => !s.ok);
  const icStep = s => s.ic || window.iconFor(s.t, '▶️');
  const icTask = m => m.ic || window.iconFor(m.title + ' ' + (m.notes || ''), '📌');
  const dots = m => m.steps.map(s => `<i class="${s.ok ? 'on' : ''}"></i>`).join('');
  const parseDay = k => { const [y, mo, d] = k.split('-').map(Number); return new Date(y, mo - 1, d); };
  const daysLeft = m => m.deadline ? Math.round((parseDay(m.deadline) - startOfDay(new Date())) / 864e5) : null;

  function deadlineInfo(m) {
    const d = daysLeft(m);
    if (d === null) return { cls: 'none', text: 'Pas de date limite' };
    if (d < 0) return { cls: 'late', text: `⚠️ En retard de ${-d} jour${d < -1 ? 's' : ''}` };
    if (d === 0) return { cls: 'today', text: '⚠️ Limite aujourd’hui !' };
    if (d === 1) return { cls: 'soon', text: 'Limite demain' };
    if (d <= 3) return { cls: 'soon', text: `Encore ${d} jours` };
    return { cls: 'ok', text: 'Limite ' + parseDay(m.deadline).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) + ` (J-${d})` };
  }

  // ---------- Liste ----------
  function sortOpen(a, b) {
    const da = daysLeft(a), db = daysLeft(b);
    if (da !== null && db !== null) return da - db;
    if (da !== null) return -1;
    if (db !== null) return 1;
    return (b.created || 0) - (a.created || 0);
  }

  function memoCard(m) {
    const info = m.done ? { cls: 'done', text: '✅ Terminé' } : deadlineInfo(m);
    const total = m.steps.length, ok = total - remaining(m).length;
    const nx = nextStep(m);
    const steps = m.steps.map((s, i) => `<li class="${s.ok ? 'ok' : ''} ${s === nx && !m.done ? 'next' : ''}" data-step="${i}"><span class="box">${s.ok ? '✓' : ''}</span><span class="ic-s">${icStep(s)}</span><span class="st">${s === nx && !m.done ? '<b class="now">👉 Maintenant</b> ' : ''}${esc(s.t)}</span>${stepMeta(s) ? `<span class="meta-s">${stepMeta(s)}</span>` : ''}</li>`).join('');
    const foot = m.done ? '' : (m.daily ? `🔔 Rappel chaque jour à ${m.time.replace(':', 'h')}` : (m.deadline ? '🔔 Rappel la veille et le jour de la limite' : '🔕 Pas de rappel'));
    return `<article class="memo ${m.done ? 'done' : ''}" style="--c:${COLORS[info.cls]}" data-mid="${m.id}">
      <div class="memo-head" data-open="${m.id}">
        <span class="ic-big">${icTask(m)}</span><span class="title">${esc(m.title)}</span><span class="dl ${info.cls}">${info.text}</span>
      </div>
      ${total ? `<div class="progress" title="${ok}/${total} fait"><i style="width:${Math.round(ok / total * 100)}%"></i></div>
      <div class="memo-foot">${ok}/${total} fait${remaining(m).length ? ` — il reste ${remaining(m).length} étape${remaining(m).length > 1 ? 's' : ''}` : ''}</div>
      <ul class="steps-view">${steps}</ul>` : ''}
      ${m.advice && !m.done ? `<div class="advice">💡 ${esc(m.advice)}</div>` : ''}
      ${m.notes ? `<div class="memo-notes">📝 ${esc(m.notes)}</div>` : ''}
      ${foot ? `<div class="memo-foot">${foot}</div>` : ''}
    </article>`;
  }

  // Tableau de bord (écran principal) : la prochaine étape de chaque tâche en cours
  function renderDash() {
    const open = memos.filter(m => !m.done).sort(sortOpen);
    const dash = $('#dash');
    dash.hidden = !open.length;
    if (!open.length) { dash.innerHTML = ''; return; }
    dash.innerHTML = `<div class="dash-head"><strong>👉 Maintenant</strong><button class="speak" data-speak="dash" aria-label="Écouter">🔊</button><button class="link" data-goto="memo">Tout voir ›</button></div>` +
      open.slice(0, 5).map(m => {
        const nx = nextStep(m), info = deadlineInfo(m);
        const idx = nx ? m.steps.indexOf(nx) : -1;
        return `<div class="dash-item" style="--c:${COLORS[info.cls]}" data-dm="${m.id}">
          <div class="bubble" data-dopen="${m.id}">${nx ? icStep(nx) : icTask(m)}</div>
          <div class="dash-body" data-dopen="${m.id}">
            <div class="dash-step">${nx ? esc(nx.t) : 'Ajouter les étapes'}</div>
            <div class="dash-task"><span class="ic-t">${icTask(m)}</span> ${esc(m.title)} <span class="dl ${info.cls}">${info.text}</span>${nx && stepMeta(nx) ? ` <span class="meta-s">${stepMeta(nx)}</span>` : ''}</div>
            ${m.steps.length ? `<div class="dots">${dots(m)}</div>` : ''}
          </div>
          ${nx ? `<button class="done-btn" data-dtick="${m.id}" data-i="${idx}" aria-label="Fait">✓</button>` : ''}
        </div>`;
      }).join('') + (open.length > 5 ? `<p class="muted dash-more">+ ${open.length - 5} autre${open.length > 6 ? 's' : ''} tâche${open.length > 6 ? 's' : ''}</p>` : '');
  }
  $('#dash').addEventListener('click', e => {
    const t = e.target.closest('[data-dtick]');
    if (t) {
      const m = memos.find(x => x.id === t.dataset.dtick); if (!m) return;
      const item = t.closest('.dash-item');
      R.fx.pop(t);
      item.classList.add('leaving');
      setTimeout(() => { toggleStep(m, +t.dataset.i); if (!m.done) { toast('Bravo ✔ — étape suivante'); const n = document.querySelector(`#dash [data-dm="${m.id}"]`); if (n) n.classList.add('arriving'); } }, 380);
      return;
    }
    if (e.target.closest('[data-speak]')) return speakDash();
    const o = e.target.closest('[data-dopen]');
    if (o) return openMemo(o.dataset.dopen);
    if (e.target.closest('[data-goto]')) R.setMode('memo');
  });

  function speakDash() {
    const open = memos.filter(m => !m.done).sort(sortOpen).slice(0, 5);
    if (!open.length) return R.speak('Aucune tâche en cours. Bravo !');
    R.speak(open.map(m => {
      const nx = nextStep(m), d = daysLeft(m);
      const when = d === null ? '' : d < 0 ? ' Attention, c\u2019est en retard.' : d === 0 ? ' C\u2019est pour aujourd\u2019hui.' : d === 1 ? ' C\u2019est pour demain.' : ` Il reste ${d} jours.`;
      return `${m.title}. ${nx ? 'Maintenant : ' + nx.t + '.' : 'Ajoutez les étapes.'}${when}`;
    }).join(' Ensuite, '));
  }

  function render() {
    renderDash();
    if (R.coach) R.coach();
    const open = memos.filter(m => !m.done);
    const todo = open.reduce((n, m) => n + remaining(m).length, 0);
    const urgent = open.filter(m => { const d = daysLeft(m); return d !== null && d <= 1; });

    const badge = $('#memo-count');
    badge.hidden = !open.length; badge.textContent = open.length;

    const sum = $('#memo-summary');
    sum.classList.toggle('calm', !urgent.length);
    if (!open.length) sum.innerHTML = '<strong>Rien en attente 👍</strong><p>Notez une tâche : je la découpe en petites étapes et je vous rappelle la suivante.</p>';
    else {
      let h = `<strong>${open.length} tâche${open.length > 1 ? 's' : ''} en cours · ${todo} chose${todo > 1 ? 's' : ''} à faire</strong>`;
      if (urgent.length) h += `<p>⚠️ Urgent : ${urgent.map(m => `<b>${esc(m.title)}</b> (${deadlineInfo(m).text.replace('⚠️ ', '')})`).join(', ')}</p>`;
      else h += '<p>Pas d’urgence pour l’instant.</p>';
      sum.innerHTML = h;
    }

    document.querySelectorAll('[data-mview]').forEach(t => t.classList.toggle('active', t.dataset.mview === mview));
    const list = mview === 'open' ? open.sort(sortOpen) : memos.filter(m => m.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
    if (R.renderTaskList) return R.renderTaskList($('#memo-list'), mview);
    $('#memo-list').innerHTML = list.length ? list.map(memoCard).join('')
      : `<div class="empty"><div class="big">📝</div><p>${mview === 'open' ? 'Aucune tâche en cours.<br>Touchez ＋ pour en créer un.' : 'Rien de terminé pour l’instant.'}</p></div>`;
  }

  function toggleStep(m, i) {
    m.steps[i].ok = !m.steps[i].ok;
    if (m.steps[i].ok && !m.startedAt) m.startedAt = Date.now();
    if (m.steps.length && !remaining(m).length && !m.done) {
      m.done = true; m.doneAt = Date.now();
      R.fx.confetti();
      toast(`Bravo, « ${m.title} » est terminé ✅`, () => { m.done = false; m.steps[i].ok = false; save(); }, 'Annuler');
    } else if (remaining(m).length && m.done) m.done = false;
    save();
  }

  $('#memo-list').addEventListener('click', e => {
    const card = e.target.closest('[data-mid]'); if (!card) return;
    const m = memos.find(x => x.id === card.dataset.mid);
    const li = e.target.closest('[data-step]');
    if (li) return toggleStep(m, +li.dataset.step);
    openMemo(m.id);
  });
  document.querySelectorAll('[data-mview]').forEach(t => t.addEventListener('click', () => { mview = t.dataset.mview; render(); }));

  // ---------- Formulaire ----------
  const dlg = $('#memo-dlg'), form = $('#memo-form');

  function stepRow(text = '', ok = false, lvl = 0, min = 0, ic = '') {
    const row = document.createElement('div');
    row.className = 'step-row';
    row.dataset.min = min || '';
    row.dataset.ic = ic || '';
    row.innerHTML = `<input type="checkbox" ${ok ? 'checked' : ''} title="Fait"><span class="ic-s">${ic || window.iconFor(text, '▶️')}</span><input type="text" placeholder="Ex : Appeler le garage pour prévenir" value="${esc(text)}">
      <select class="lvl" title="Difficulté"><option value="0">–</option><option value="1">🟢</option><option value="2">🟡</option><option value="3">🔴</option></select>
      <button type="button" class="x" title="Enlever">✕</button>`;
    row.querySelector('.lvl').value = String(lvl || 0);
    row.querySelector('input[type=text]').addEventListener('input', e => { row.dataset.ic = ''; row.querySelector('.ic-s').textContent = window.iconFor(e.target.value, '▶️'); });
    row.querySelector('.x').onclick = () => row.remove();
    row.querySelector('input[type=text]').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); const r = stepRow(); row.after(r); r.querySelector('input[type=text]').focus(); }
    });
    return row;
  }
  $('#memo-add-step').addEventListener('click', () => { const r = stepRow(); $('#memo-steps').append(r); r.querySelector('input[type=text]').focus(); });

  function openMemo(id = null, draft = {}) {
    editingId = id;
    const m = id ? memos.find(x => x.id === id) : null;
    form.reset();
    const f = form.elements;
    f.title.value = m?.title ?? draft.title ?? '';
    f.notes.value = m?.notes ?? '';
    f.deadline.value = m?.deadline ?? draft.deadline ?? '';
    f.plan.value = m?.planDay ?? draft.planDay ?? '';
    f.time.value = m?.planTime ?? draft.planTime ?? '10:00';
    const box = $('#memo-steps'); box.innerHTML = '';
    (m?.steps.length ? m.steps : [{ t: '' }, { t: '' }]).forEach(s => box.append(stepRow(s.t, s.ok, s.lvl, s.min, s.ic)));
    formIcon = m?.ic || '';
    formAdvice = m?.advice || '';
    showAdvice();
    $('#memo-form-title').textContent = m ? 'Modifier la tâche' : 'Nouvelle tâche';
    $('#memo-edit-actions').hidden = !m;
    $('#memo-done').textContent = m?.done ? '↩️ Remettre en cours' : '✅ Tout est fait';
    R.setMode('memo');
    dlg.showModal();
    if (!m) (f.title.value ? box.querySelector('input[type=text]') : f.title).focus();
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    const f = form.elements;
    const steps = [...$('#memo-steps').querySelectorAll('.step-row')]
      .map(r => {
        const st = { t: r.querySelector('input[type=text]').value.trim(), ok: r.querySelector('input[type=checkbox]').checked };
        const lvl = +r.querySelector('.lvl').value, min = +r.dataset.min;
        if (r.dataset.ic) st.ic = r.dataset.ic;
        if (lvl) st.lvl = lvl;
        if (min) st.min = min;
        return st;
      })
      .filter(s => s.t);
    const planDay = f.plan.value, planTime = planDay ? (f.time.value || '10:00') : '';
    const data = { title: f.title.value.trim(), notes: f.notes.value.trim(), deadline: f.deadline.value, time: '09:00', daily: false, planDay, planTime, steps, advice: formAdvice, ic: formIcon };
    if (editingId) {
      const m = memos.find(x => x.id === editingId);
      if (m.planDay !== planDay || m.planTime !== planTime) data.planFired = '';
      Object.assign(m, data);
      if (steps.length && !remaining(m).length) { m.done = true; m.doneAt = m.doneAt || Date.now(); }
      else if (remaining(m).length) m.done = false;
    } else {
      // Le premier rappel : aujourd'hui si l'heure n'est pas encore passée, sinon demain.
      memos.push({ id: uid(), created: Date.now(), done: false, snooze: null, lastDay: alreadyPassedToday(data.time) ? dayKey(new Date()) : '', ...data });
    }
    dlg.close(); mview = 'open'; save(); toast(planDay ? `Tâche enregistrée — alarme ${planDay === dayKey(new Date()) ? 'aujourd’hui' : 'le ' + new Date(planDay + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' })} à ${planTime.replace(':', 'h')} 🔔` : 'Tâche enregistrée ✔'); R.askNotifOnce();
  });
  // Le plus simple d'abord (les étapes faites restent en haut, l'ordre est gardé à niveau égal)
  $('#memo-sort').addEventListener('click', () => {
    const box = $('#memo-steps');
    const rows = [...box.querySelectorAll('.step-row')];
    const key = r => r.querySelector('input[type=checkbox]').checked ? -1 : (+r.querySelector('.lvl').value || 2);
    rows.map((r, i) => [r, i]).sort((a, b) => key(a[0]) - key(b[0]) || a[1] - b[1]).forEach(([r]) => box.append(r));
    toast('Étapes rangées : la plus simple d\u2019abord');
  });

  // ---------- Assistant : découper une grande tâche ----------
  let formAdvice = '', formIcon = '';
  function showAdvice() {
    const a = $('#memo-advice');
    a.hidden = !formAdvice;
    a.textContent = formAdvice ? '💡 ' + formAdvice : '';
  }
  let sample = null;
  let server = false; // version Hostinger : ia.php
  const IA_CODE = 'rdv.ia.code';
  if (window.claude && typeof window.claude.use === 'function') {
    window.claude.use('sample').then(fn => { sample = fn; $('#ai-box').hidden = !fn; }).catch(() => {});
  } else if (location.protocol.startsWith('http')) {
    fetch('ia.php?action=status', { cache: 'no-store' }).then(r => r.json()).then(j => {
      if (!j || !j.ok || !j.ready) return;
      server = true;
      $('#ai-box').hidden = false;
      $('#ia-foot').hidden = false;
    }).catch(() => {});
  }

  // ---------- Réglage de l'assistant (code + clé, une seule fois) ----------
  const iaDlg = $('#ia-dlg'), iaForm = $('#ia-form');
  let iaAfter = null;
  async function iaPost(action, body) {
    const r = await fetch('ia.php?action=' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let j = null; try { j = await r.json(); } catch (_) {}
    if (!j || !j.ok) throw { code: (j && j.error) || 'network' };
    return j;
  }
  function openIaSettings(after) {
    iaAfter = after || null;
    iaForm.reset();
    iaForm.elements.code.value = localStorage.getItem(IA_CODE) || '';
    iaDlg.showModal();
  }
  $('#btn-ia').addEventListener('click', () => openIaSettings());
  $('#ia-cancel').addEventListener('click', () => iaDlg.close());
  iaForm.addEventListener('submit', async e => {
    e.preventDefault();
    const code = iaForm.elements.code.value.trim(), key = iaForm.elements.key.value.trim();
    const btn = iaForm.querySelector('[type=submit]');
    btn.disabled = true;
    try {
      const j = await iaPost('setup', { code, key });
      localStorage.setItem(IA_CODE, code);
      iaForm.elements.key.value = '';
      if (!j.configured) { toast('Code bon 👍 — ajoutez maintenant la clé API'); iaForm.elements.key.focus(); return; }
      iaDlg.close();
      toast('✨ Assistant prêt');
      const f = iaAfter; iaAfter = null; if (f) f();
    } catch (err) {
      const c = err.code;
      toast(c === 'bad_code' ? '🔑 Code d\u2019accès incorrect' : c === 'bad_key' ? 'Cette clé API n\u2019est pas acceptée' : c === 'too_many_tries' ? 'Trop d\u2019essais, réessayez dans une heure' : 'Le serveur n\u2019a pas répondu, réessayez');
    } finally { btn.disabled = false; }
  });

  $('#memo-ai').addEventListener('click', async () => {
    if (!sample && !server) return;
    if (server && !localStorage.getItem(IA_CODE)) return openIaSettings(() => $('#memo-ai').click());
    const f = form.elements;
    const title = f.title.value.trim();
    if (!title) { f.title.focus(); return toast('Écrivez d\u2019abord la tâche'); }
    const rows = [...$('#memo-steps').querySelectorAll('.step-row')];
    const done = rows.filter(r => r.querySelector('input[type=checkbox]').checked);
    const existing = rows.filter(r => !r.querySelector('input[type=checkbox]').checked).map(r => r.querySelector('input[type=text]').value.trim()).filter(Boolean);
    const btn = $('#memo-ai');
    btn.disabled = true; btn.textContent = '⏳ L\u2019assistant réfléchit…';
    const prompt = `Tu aides une personne à s'organiser. Elle a une grande tâche à faire et ne sait pas par quoi commencer.
Tâche : ${title}
Détails : ${f.notes.value.trim() || 'aucun'}
Date limite : ${f.deadline.value || 'aucune'} (nous sommes le ${dayKey(new Date())})
Étapes déjà notées : ${existing.length ? existing.join(' ; ') : 'aucune'}
Étapes déjà faites : ${done.length ? done.map(r => r.querySelector('input[type=text]').value.trim()).join(' ; ') : 'aucune'}

Découpe ce qu'il reste à faire en 3 à 8 petites étapes concrètes, chacune faisable en une seule fois.
Range-les en commençant par la plus simple et la plus rapide, pour se lancer facilement, tout en gardant l'ordre logique (une étape qui dépend d'une autre vient après).
Reprends les étapes déjà notées si elles sont utiles, sans répéter celles déjà faites.
Écris en français simple, chaque étape commence par un verbe (Appeler, Écrire, Acheter…), 80 caractères maximum.
Réponds uniquement avec ce JSON :
{"icone": "🚗", "conseil": "une ou deux phrases : par quoi commencer et pourquoi", "etapes": [{"icone": "📞", "t": "Appeler le garage pour un devis", "min": 10, "niveau": 1}]}
"icone" = UN seul emoji qui représente la chose concrète (l'objet, le lieu ou l'action : 📞 appeler, 💶 payer, 🚗 voiture, 🏦 banque, 📄 papiers…) pour comprendre sans lire.
"min" = minutes estimées (nombre), "niveau" = 1 facile, 2 moyen, 3 difficile.`;
    try {
      let res;
      if (sample) res = await sample.json(prompt);
      else {
        const txt = r => r.querySelector('input[type=text]').value.trim();
        try {
          res = (await iaPost('split', { code: localStorage.getItem(IA_CODE), title, notes: f.notes.value.trim(), deadline: f.deadline.value, today: dayKey(new Date()), existing, done: done.map(txt).filter(Boolean) })).result;
        } catch (err) {
          if (err.code === 'bad_code' || err.code === 'no_key') { localStorage.removeItem(IA_CODE); openIaSettings(() => $('#memo-ai').click()); throw { code: 'cancelled' }; }
          if (err.code === 'no_credit') { toast('Plus de crédit sur le compte Anthropic (console.anthropic.com)'); throw { code: 'cancelled' }; }
          if (err.code === 'too_many_tries') { toast('Trop d\u2019essais, réessayez dans une heure'); throw { code: 'cancelled' }; }
          throw err;
        }
      }
      const list = Array.isArray(res?.etapes) ? res.etapes : [];
      const steps = list.map(x => ({ t: String(x?.t || '').trim().slice(0, 140), min: Math.max(0, Math.min(600, Math.round(+x?.min || 0))), lvl: [1, 2, 3].includes(+x?.niveau) ? +x.niveau : 0, ic: window.cleanIcon(x?.icone) })).filter(x => x.t);
      if (!steps.length) throw { code: 'empty' };
      const box = $('#memo-steps');
      rows.filter(r => !r.querySelector('input[type=checkbox]').checked).forEach(r => r.remove());
      steps.forEach(st => box.append(stepRow(st.t, false, st.lvl, st.min, st.ic)));
      formIcon = window.cleanIcon(res?.icone) || formIcon;
      formAdvice = String(res?.conseil || '').trim().slice(0, 400);
      showAdvice();
      toast(`${steps.length} étapes proposées — modifiez-les si besoin, puis Enregistrer`);
    } catch (e) {
      const c = e && e.code;
      if (c === 'not_granted' || c === 'sampling_disabled' || c === 'not_declared' || c === 'capability_disabled' || c === 'capability_removed') { $('#ai-box').hidden = true; sample = null; toast('L\u2019assistant n\u2019est pas disponible ici'); }
      else if (c === 'rate_limited') toast('L\u2019assistant est très demandé, réessayez dans un moment');
      else if (c !== 'cancelled') toast('L\u2019assistant n\u2019a pas pu répondre, réessayez');
    } finally {
      btn.disabled = false; btn.textContent = '✨ Découper en petites étapes';
    }
  });

  function alreadyPassedToday(t) { const [h, mi] = t.split(':').map(Number); const n = new Date(); return n.getHours() * 60 + n.getMinutes() >= h * 60 + mi; }

  $('#memo-cancel').addEventListener('click', () => dlg.close());
  $('#memo-delete').addEventListener('click', () => {
    const removed = memos.find(x => x.id === editingId);
    memos = memos.filter(x => x.id !== editingId);
    dlg.close(); save();
    toast('Supprimé', () => { memos.push(removed); save(); }, 'Annuler');
  });
  $('#memo-done').addEventListener('click', () => {
    const m = memos.find(x => x.id === editingId);
    m.done = !m.done; m.doneAt = Date.now();
    if (m.done) m.steps.forEach(s => { s.ok = true; });
    dlg.close(); save();
    if (m.done) toast(`Bravo, « ${m.title} » est terminé ✅`);
  });

  // Création rapide : « Réparer la voiture avant vendredi » → ouvre le formulaire pour lister les choses à faire
  $('#memo-quick').addEventListener('submit', e => {
    e.preventDefault();
    const raw = $('#memo-quick-input').value.trim();
    let draft = {};
    if (raw) {
      const p = window.__rdv.parseQuick(raw.replace(/\s(avant|pour|d'ici)\s*$/i, ''));
      let title = (p.title || raw).replace(/\s+(?:avant|pour|d'ici|jusqu'à|jusqu'au)(?:\s+(?:le|la))?$/i, '').trim();
      draft = { title: title || raw, deadline: p.date ? dayKey(p.date) : '' };
    }
    $('#memo-quick-input').value = '';
    openMemo(null, draft);
  });
  $('#fab').addEventListener('click', () => { if (document.body.dataset.mode === 'memo') openMemo(); });

  // ---------- Rappel de chaque jour ----------
  function reminderBody(m) {
    const rest = remaining(m);
    const info = deadlineInfo(m);
    let head = rest.length ? `Il reste ${rest.length} chose${rest.length > 1 ? 's' : ''} à faire` : 'Tâche en cours';
    if (m.deadline) head += ` — ${info.text.replace('⚠️ ', '').toLowerCase()}`;
    return { head, rest, info };
  }

  function fire(m) {
    const { head, rest } = reminderBody(m);
    const text = head + (rest.length ? '\n👉 Maintenant : ' + rest[0].t + (rest.length > 1 ? '\nEnsuite :\n' + rest.slice(1).map(s => '• ' + s.t).join('\n') : '') : '') + (m.notes ? '\n📝 ' + m.notes : '');
    notify(icTask(m) + ' ' + m.title, text, 'memo-' + m.id);
    const id = m.id;
    const alarmHtml = () => {
      const x = memos.find(y => y.id === id); if (!x) return '';
      const b = reminderBody(x);
      return `<p class="muted">${esc(b.head)}</p>` +
        (x.steps.length ? `<ul class="alarm-list">${x.steps.map((s, i) => `<li class="${s.ok ? 'ok' : ''}" data-astep="${i}"><span class="box">${s.ok ? '✓' : ''}</span><span class="ic-s">${icStep(s)}</span><span>${esc(s.t)}</span></li>`).join('')}</ul>` : '') +
        (x.notes ? `<p class="muted" style="white-space:pre-wrap;text-align:left">📝 ${esc(x.notes)}</p>` : '');
    };
    R.pushAlarm({
      title: icTask(m) + ' ' + m.title,
      html: alarmHtml(),
      snoozeLabel: 'Me rappeler dans 1 h',
      onSnooze: () => { const x = memos.find(y => y.id === id); if (x) { x.snooze = Date.now() + 3600e3; persist(); } toast('Rappel dans 1 heure'); },
      onOpen: () => openMemo(id),
      onClick: e => {
        const li = e.target.closest('[data-astep]'); if (!li) return;
        const x = memos.find(y => y.id === id); if (!x) return;
        toggleStep(x, +li.dataset.astep);
        const box = document.querySelector('#alarm-text');
        box.innerHTML = `<h2 style="margin:6px 0">${esc(icTask(x) + ' ' + x.title)}</h2>` + alarmHtml();
      },
    });
  }

  function tick(now) {
    const today = dayKey(now);
    let changed = false;
    const due = [];
    for (const m of memos) {
      if (m.done) continue;
      if (m.snooze && now.getTime() >= m.snooze) { m.snooze = null; changed = true; due.push(m); continue; }
      if (m.snooze || m.lastDay === today) continue;
      // Un seul système de rappel : la tâche sonne à l'heure prévue (taches.js).
      // Ici, seulement la date limite (la veille et le jour J) pour une tâche sans jour prévu.
      const d = daysLeft(m);
      const wanted = !m.planDay && d !== null && (d === 0 || d === 1);
      if (!wanted) continue;
      const [h, mi] = (m.time || '09:00').split(':').map(Number);
      if (now.getHours() * 60 + now.getMinutes() < h * 60 + mi) continue;
      m.lastDay = today; changed = true;
      due.push(m);
    }
    // 1 ou 2 tâches : un rappel chacune. Plus : un seul rappel « Votre journée ».
    if (due.length <= 2) due.forEach(fire);
    else fireGroup(due);
    if (changed) { persist(); render(); }
  }

  function fireGroup(list) {
    const ids = list.sort(sortOpen).map(m => m.id);
    const lines = () => ids.map(id => memos.find(m => m.id === id)).filter(m => m && !m.done);
    notify('☀️ Votre journée : ' + list.length + ' tâches', list.map(m => { const nx = nextStep(m); return '• ' + m.title + (nx ? ' → ' + nx.t : ''); }).join('\n'), 'memo-day');
    R.pushAlarm({
      title: '☀️ Votre journée',
      html: `<p class="muted">${list.length} tâches en cours — la prochaine étape de chacune :</p><ul class="alarm-list">` + lines().map(m => {
        const nx = nextStep(m), i = nx ? m.steps.indexOf(nx) : -1, d = daysLeft(m);
        return `<li data-gm="${m.id}" data-gi="${i}"><span class="box"></span><span class="ic-s">${nx ? icStep(nx) : icTask(m)}</span><span><b>${esc(nx ? nx.t : 'Ajouter les étapes')}</b><br><small class="muted">${esc(m.title)}${d !== null && d <= 1 ? ' · ⚠️ ' + (d < 0 ? 'en retard' : d === 0 ? 'aujourd’hui' : 'demain') : ''}</small></span></li>`;
      }).join('') + '</ul>',
      snoozeLabel: 'Me rappeler dans 1 h',
      onSnooze: () => { const t = Date.now() + 3600e3; for (const m of lines()) m.snooze = t; persist(); toast('Rappel dans 1 heure'); },
      onOpen: () => R.setMode('plan'),
      onClick: e => {
        const li = e.target.closest('[data-gm]'); if (!li || li.classList.contains('ok')) return;
        const m = memos.find(x => x.id === li.dataset.gm), i = +li.dataset.gi;
        if (!m || i < 0) return openMemo(li.dataset.gm);
        li.classList.add('ok'); li.querySelector('.box').textContent = '✓';
        toggleStep(m, i);
      },
    });
  }

  // ---------- Branchements avec app.js ----------
  R.tickers.push(tick);
  R.renderers.push(render);
  R.openers.push(tag => { const id = String(tag).replace(/^memo-/, ''); if (memos.some(m => m.id === id)) openMemo(id); });
  R.backups.push({
    get: () => ({ memos }),
    restore: data => {
      if (!Array.isArray(data.memos)) return 0;
      const ids = new Set(memos.map(m => m.id)); let n = 0;
      for (const m of data.memos) if (m && m.id && m.title && !ids.has(m.id)) { memos.push({ steps: [], time: '09:00', daily: true, ...m }); n++; }
      persist(); render(); return n;
    },
  });
  R.getMemos = () => memos;
  R.openMemo = id => openMemo(id);
  R.newMemo = () => openMemo();
  R.tickStep = (id, i) => { const m = memos.find(x => x.id === id); if (m && m.steps[i]) { toggleStep(m, i); if (!m.done) toast('Bravo ✔'); } };
  R.saveMemos = () => save();
  R.renderMemos = () => render();
  R.addMemo = data => {
    const m = { id: uid(), created: Date.now(), done: false, snooze: null, notes: '', deadline: '', time: '09:00', daily: false, advice: '', steps: [], ...data };
    m.lastDay = alreadyPassedToday(m.time) ? dayKey(new Date()) : '';
    memos.push(m); save(); return m.id;
  };
  R.completeMemo = id => {
    const m = memos.find(x => x.id === id); if (!m) return;
    const before = m.steps.map(s => s.ok);
    m.steps.forEach(s => { s.ok = true; }); m.done = true; m.doneAt = Date.now();
    R.fx.confetti(); save();
    toast(`Bravo, « ${m.title} » est terminée ✅`, () => { m.done = false; m.steps.forEach((s, i) => { s.ok = before[i]; }); save(); }, 'Annuler');
  };
  R.deleteMemo = id => {
    const removed = memos.find(x => x.id === id); if (!removed) return;
    memos = memos.filter(x => x.id !== id); save();
    toast('🗑️ « ' + removed.title + ' » effacée', () => { memos.push(removed); save(); }, 'Annuler');
  };
  R.clearDoneMemos = () => {
    const gone = memos.filter(x => x.done); if (!gone.length) return;
    memos = memos.filter(x => !x.done); save();
    toast(`🗑️ ${gone.length} tâche${gone.length > 1 ? 's' : ''} terminée${gone.length > 1 ? 's' : ''} effacée${gone.length > 1 ? 's' : ''}`, () => { memos = memos.concat(gone); save(); }, 'Annuler');
  };
  R.replaceMemos = list => { memos = list; try { localStorage.setItem(KEY, JSON.stringify(memos)); } catch {} render(); };
  setInterval(render, 60000);

  render();
})();
