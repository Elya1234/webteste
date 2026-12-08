/* 🗓️ Planning : tout au même endroit, jour par jour.
   Les rendez-vous à leur heure, les tâches à finir, et dans les moments libres
   d'aujourd'hui, les prochaines étapes qui rentrent dans le temps libre. */
(() => {
  'use strict';
  const R = window.RDV;
  const { esc, dayKey, startOfDay, addDays } = R;
  const $ = s => document.querySelector(s);
  const DAY_START = 8, DAY_END = 21;   // heures où l'on propose des étapes
  const MIN_GAP = 20;                  // un moment libre fait au moins 20 min

  let sel = startOfDay(new Date());
  let wk = 0; // semaines d'écart avec aujourd'hui

  const startOf = it => { const [d, t] = it.start.split('T'); const [y, mo, da] = d.split('-').map(Number); const [h, mi] = (t || '00:00').split(':').map(Number); return new Date(y, mo - 1, da, h || 0, mi || 0); };
  const hasTime = it => /T\d{2}:\d{2}/.test(it.start);
  const endOf = it => new Date(startOf(it).getTime() + (it.duration || 60) * 6e4);
  const hm = d => d.getHours() + 'h' + (d.getMinutes() ? String(d.getMinutes()).padStart(2, '0') : '');
  const parseDay = k => { const [y, mo, d] = k.split('-').map(Number); return new Date(y, mo - 1, d); };
  const daysLeft = m => m.deadline ? Math.round((parseDay(m.deadline) - startOfDay(new Date())) / 864e5) : null;
  const fmtMin = n => n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ' ' + String(n % 60).padStart(2, '0') : ''}`;
  const LVL = { 1: '🟢', 2: '🟡', 3: '🔴' };
  const icStep = s => s.ic || window.iconFor(s.t, '▶️');
  const icTask = m => m.ic || window.iconFor(m.title + ' ' + (m.notes || ''), '📌');
  const items = () => (R.getItems ? R.getItems() : []).filter(it => it.start);
  const memos = () => (R.getMemos ? R.getMemos() : []).filter(m => !m.done);
  const dayName = d => {
    const n = Math.round((startOfDay(d) - startOfDay(new Date())) / 864e5);
    const full = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    return n === 0 ? 'Aujourd’hui' : n === 1 ? 'Demain' : n === -1 ? 'Hier' : full.charAt(0).toUpperCase() + full.slice(1);
  };

  // Tâches dans l'ordre d'urgence (retard, limite proche, puis le reste)
  function urgentFirst(a, b) {
    const da = daysLeft(a), db = daysLeft(b);
    if (da !== null && db !== null) return da - db;
    if (da !== null) return -1;
    if (db !== null) return 1;
    return (b.created || 0) - (a.created || 0);
  }

  // Ce qui se passe un jour donné
  function dayData(d) {
    const k = dayKey(d);
    const appts = items().filter(it => it.start.slice(0, 10) === k).sort((a, b) => startOf(a) - startOf(b));
    const due = memos().filter(m => m.deadline === k || (dayKey(d) === dayKey(new Date()) && daysLeft(m) !== null && daysLeft(m) < 0)).sort(urgentFirst);
    return { k, appts, due };
  }

  // Moments libres entre les rendez-vous (aujourd'hui : à partir de maintenant)
  function freeSlots(d, appts) {
    const now = new Date();
    const isToday = dayKey(d) === dayKey(now);
    let cur = new Date(d); cur.setHours(DAY_START, 0, 0, 0);
    if (isToday && now > cur) { cur = new Date(now); cur.setSeconds(0, 0); cur.setMinutes(Math.ceil(cur.getMinutes() / 5) * 5); }
    const end = new Date(d); end.setHours(DAY_END, 0, 0, 0);
    const slots = [];
    for (const it of appts.filter(hasTime).filter(it => !it.done)) {
      const s = startOf(it), e = endOf(it);
      if (s > cur && (s - cur) / 6e4 >= MIN_GAP) slots.push({ from: new Date(cur), to: s < end ? s : end });
      if (e > cur) cur = e;
    }
    if (end > cur && (end - cur) / 6e4 >= MIN_GAP) slots.push({ from: new Date(cur), to: end });
    return slots.filter(sl => sl.to > sl.from);
  }

  // Ranger les prochaines étapes des tâches dans les moments libres d'aujourd'hui
  function fillSlots(slots) {
    // une à deux étapes par tâche, les plus urgentes d'abord
    const queue = [];
    for (const m of memos().sort(urgentFirst)) {
      m.steps.map((s, i) => ({ m, s, i })).filter(x => !x.s.ok).slice(0, 2).forEach(x => queue.push(x));
    }
    const used = new Set();
    return slots.map(sl => {
      let room = Math.round((sl.to - sl.from) / 6e4) - 5;
      const picks = [];
      for (const x of queue) {
        if (used.has(x)) continue;
        if (picks.length >= 3) break;
        // ne pas proposer la 2e étape d'une tâche avant la 1re
        if (queue.some(y => y.m === x.m && y.i < x.i && !used.has(y))) continue;
        const need = x.s.min || 15;
        if (need <= room) { picks.push(x); used.add(x); room -= need; }
      }
      return { ...sl, picks };
    });
  }

  // ---------- Affichage ----------
  function renderWeek() {
    const today = startOfDay(new Date());
    let h = '';
    for (let j = 0; j < 7; j++) {
      const i = wk * 7 + j;
      const d = addDays(today, i), { appts, due } = dayData(d);
      const dots = appts.slice(0, 4).map(it => `<i style="background:${R.catOf ? R.catOf(it.cat).c : '#4f46e5'}"></i>`).join('') + (due.length ? '<i class="due"></i>' : '');
      h += `<button data-pday="${dayKey(d)}" class="${dayKey(d) === dayKey(sel) ? 'sel' : ''} ${i === 0 ? 'today' : ''}">
        <span class="wd">${i === 0 ? 'Auj.' : d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')}</span>
        <span class="dn">${d.getDate()}</span><span class="dots">${dots}</span></button>`;
    }
    $('#plan-week').innerHTML = `<button data-pnav="-1" aria-label="Semaine d’avant" ${wk <= 0 ? 'disabled' : ''}>‹</button>${h}<button data-pnav="1" aria-label="Semaine d’après">›</button>`;
  }

  function apptRow(it, now) {
    const past = (hasTime(it) ? endOf(it) : addDays(startOfDay(startOf(it)), 1)) < now;
    const c = R.catOf ? R.catOf(it.cat).c : '#4f46e5';
    return `<div class="pl-row appt ${past || it.done ? 'past' : ''}" style="--c:${c}" data-popen-rdv="${it.id}">
      <div class="pl-time">${hasTime(it) ? hm(startOf(it)) : '—'}${hasTime(it) ? `<small>${hm(endOf(it))}</small>` : ''}</div>
      <div class="pl-ic">${window.iconFor(it.title + ' ' + (it.place || ''), '📅')}</div>
      <div class="pl-body"><b>${esc(it.title)}</b>${it.place || it.person ? `<small>${it.place ? '📍 ' + esc(it.place) : ''}${it.place && it.person ? ' · ' : ''}${it.person ? '👤 ' + esc(it.person) : ''}</small>` : ''}</div>
    </div>`;
  }

  function stepRow(x) {
    return `<div class="pl-step" data-pm="${x.m.id}">
      <span class="pl-ic">${icStep(x.s)}</span>
      <div class="pl-body" data-popen-memo="${x.m.id}"><b>${esc(x.s.t)}</b><small>${icTask(x.m)} ${esc(x.m.title)}${x.s.lvl ? ' · ' + LVL[x.s.lvl] : ''}${x.s.min ? ' · ' + fmtMin(x.s.min) : ''}</small></div>
      <button class="done-btn" data-ptick="${x.m.id}" data-i="${x.i}" aria-label="Fait">✓</button>
    </div>`;
  }

  // ---------- ⭐ Mes tâches : en grand, en haut de l'accueil ----------
  let showAll = false;
  const SHOW_TASKS = 4;
  function renderTasks() {
    const box = $('#plan-tasks');
    const open = memos().sort(urgentFirst);
    box.hidden = !open.length;
    if (!open.length) { box.innerHTML = ''; return; }
    const list = showAll ? open : open.slice(0, SHOW_TASKS);
    box.innerHTML = `<div class="pt-head"><strong>⭐ Mes tâches</strong><span class="pt-count">${open.length} en cours</span><button class="speak" data-tspeak aria-label="Écouter">🔊</button></div>` +
      list.map(m => {
        const nx = m.steps.find(s => !s.ok), i = nx ? m.steps.indexOf(nx) : -1, d = daysLeft(m);
        const done = m.steps.filter(s => s.ok).length, tot = m.steps.length;
        const flag = d === null ? '' : d < 0 ? `<span class="pt-flag late">⚠️ En retard</span>` : d === 0 ? `<span class="pt-flag late">⚠️ Aujourd’hui</span>` : d === 1 ? `<span class="pt-flag soon">Demain</span>` : d <= 7 ? `<span class="pt-flag">J-${d}</span>` : '';
        return `<div class="pt-card ${d !== null && d <= 0 ? 'urgent' : ''}" data-pm="${m.id}">
          <div class="pt-ic" data-popen-memo="${m.id}">${icTask(m)}</div>
          <div class="pt-body" data-popen-memo="${m.id}">
            <div class="pt-title">${esc(m.title)} ${flag}</div>
            <div class="pt-next">${nx ? `👉 <b>${esc(nx.t)}</b>${nx.min ? ` <span class="muted">· ${fmtMin(nx.min)}</span>` : ''}` : '<span class="muted">Ajouter les étapes</span>'}</div>
            ${tot ? `<div class="pt-bar"><i style="width:${Math.round(done / tot * 100)}%"></i></div><div class="pt-prog muted">${done}/${tot} étapes</div>` : ''}
          </div>
          ${nx ? `<button class="done-btn" data-ptick="${m.id}" data-i="${i}" aria-label="Étape faite">✓</button>` : ''}
        </div>`;
      }).join('') +
      (open.length > SHOW_TASKS ? `<button class="pt-more" data-tmore>${showAll ? 'Voir moins ▲' : `Voir les ${open.length - SHOW_TASKS} autres ▼`}</button>` : '');
  }
  $('#plan-tasks').addEventListener('click', e => {
    const t = e.target;
    const tick = t.closest('[data-ptick]');
    if (tick) {
      R.fx.pop(tick);
      const card = tick.closest('.pt-card'); if (card) card.classList.add('ticked');
      setTimeout(() => R.tickStep(tick.dataset.ptick, +tick.dataset.i), 350);
      return;
    }
    if (t.closest('[data-tmore]')) { showAll = !showAll; return renderTasks(); }
    if (t.closest('[data-tspeak]')) {
      const open = memos().sort(urgentFirst);
      return R.speak(`Vous avez ${open.length} tâche${open.length > 1 ? 's' : ''} en cours. ` + open.map(m => { const nx = m.steps.find(s => !s.ok); return m.title + (nx ? ' : maintenant, ' + nx.t : '') + '.'; }).join(' '));
    }
    const m = t.closest('[data-popen-memo]'); if (m) return R.openMemo(m.dataset.popenMemo);
  });

  // Le conseiller passe sous « Mes tâches » sur l'accueil, et reste en haut ailleurs
  function placeCoach() {
    const c = $('#coach'); if (!c) return;
    if (document.body.dataset.mode === 'plan') { if (c.previousElementSibling !== $('#plan-tasks')) $('#plan-tasks').after(c); }
    else if (c.nextElementSibling !== $('#mode-plan')) $('#mode-plan').before(c);
  }

  function render() {
    if (!$('#plan-day')) return;
    placeCoach();
    renderTasks();
    renderWeek();
    const now = new Date();
    const isToday = dayKey(sel) === dayKey(now);
    const isPast = startOfDay(sel) < startOfDay(now);
    const { appts, due } = dayData(sel);
    const hasTimed = appts.some(hasTime);
    // Sans rendez-vous, « Mes tâches » suffit : pas de grand bloc « Libre » en double
    const slots = !hasTimed || isPast ? [] : isToday ? fillSlots(freeSlots(sel, appts)) : freeSlots(sel, appts).map(s => ({ ...s, picks: [] }));
    const nSteps = slots.reduce((n, s) => n + s.picks.length, 0);

    let h = `<div class="pl-head"><div><strong>${dayName(sel)}</strong><span class="muted">${[
      appts.length ? `📅 ${appts.length} rendez-vous` : '',
      nSteps ? `✅ ${nSteps} étape${nSteps > 1 ? 's' : ''}` : '',
      due.length ? `⏰ ${due.length} à finir` : '',
    ].filter(Boolean).join(' · ') || 'Rien de prévu'}</span></div>
      <button class="speak" data-pspeak aria-label="Écouter">🔊</button></div>`;

    // À finir ce jour-là (ou en retard)
    if (due.length) h += `<div class="pl-due">` + due.map(m => {
      const d = daysLeft(m), nx = m.steps.find(s => !s.ok), i = m.steps.indexOf(nx);
      return `<div class="pl-due-row" data-popen-memo="${m.id}"><span class="pl-ic">${icTask(m)}</span>
        <div class="pl-body"><b>${esc(m.title)}</b><small>${d < 0 ? `⚠️ en retard de ${-d} j` : '⏰ à finir ce jour-là'}${nx ? ' · 👉 ' + esc(nx.t) : ''}</small></div>
        ${nx ? `<button class="done-btn" data-ptick="${m.id}" data-i="${i}" aria-label="Fait">✓</button>` : ''}</div>`;
    }).join('') + `</div>`;

    // Fil de la journée : rendez-vous + moments libres, dans l'ordre
    const timed = appts.filter(hasTime), untimed = appts.filter(it => !hasTime(it));
    const events = [
      ...timed.map(it => ({ t: startOf(it), html: apptRow(it, now) })),
      ...slots.map(sl => ({ t: sl.from, html: `<div class="pl-free"><div class="pl-free-head">🌿 Libre <b>${hm(sl.from)} – ${hm(sl.to)}</b>${sl.picks.length ? ' · vous pouvez :' : ''}</div>${sl.picks.map(stepRow).join('')}</div>` })),
    ];
    if (isToday) events.push({ t: new Date(now.getTime() - 6e4), html: `<div class="pl-now"><span>${hm(now)}</span></div>`, now: true });
    events.sort((a, b) => a.t - b.t || (a.now ? -1 : b.now ? 1 : 0));
    // pas de trait « maintenant » à la toute fin si rien ne suit
    while (events.length && events[events.length - 1].now) events.pop();

    h += untimed.map(it => apptRow(it, now)).join('');
    h += events.length ? `<div class="pl-line">${events.map(e => e.html).join('')}</div>` : '';
    if (!appts.length && !due.length && !nSteps && !events.length)
      h += `<p class="pl-empty">🌿 ${isPast ? 'Rien ce jour-là.' : 'Pas de rendez-vous' + (memos().length && isToday ? ' — avancez sur vos tâches ⬆️' : '.')}</p>`;

    if (!isPast) h += `<div class="pl-add"><button class="btn" data-padd="rdv">＋ Rendez-vous</button><button class="btn" data-padd="memo">＋ Tâche</button></div>`;
    $('#plan-day').innerHTML = h;
  }

  function speakDay() {
    const now = new Date();
    const { appts, due } = dayData(sel);
    const isToday = dayKey(sel) === dayKey(now);
    const parts = [dayName(sel) + '.'];
    const up = appts.filter(it => !isToday || !hasTime(it) || endOf(it) > now);
    if (up.length) parts.push(up.map(it => (hasTime(it) ? `À ${hm(startOf(it)).replace('h', ' heures ')}, ` : '') + it.title + (it.place ? ', à ' + it.place : '')).join('. ') + '.');
    else parts.push('Pas de rendez-vous.');
    if (due.length) parts.push('À finir : ' + due.map(m => m.title).join(', ') + '.');
    if (isToday) {
      const picks = fillSlots(freeSlots(sel, appts)).flatMap(s => s.picks);
      if (picks.length) parts.push('Dans vos moments libres, vous pouvez : ' + picks.map(x => x.s.t).join(', puis ') + '.');
    }
    R.speak(parts.join(' '));
  }

  $('#plan-week').addEventListener('click', e => {
    const n = e.target.closest('[data-pnav]');
    if (n) { wk = Math.max(0, wk + +n.dataset.pnav); sel = addDays(startOfDay(new Date()), wk * 7); return render(); }
    const b = e.target.closest('[data-pday]'); if (!b) return;
    sel = parseDay(b.dataset.pday); render();
  });
  $('#plan-day').addEventListener('click', e => {
    const t = e.target;
    const tick = t.closest('[data-ptick]');
    if (tick) {
      R.fx.pop(tick);
      const row = tick.closest('.pl-step, .pl-due-row'); if (row) row.classList.add('leaving');
      setTimeout(() => R.tickStep(tick.dataset.ptick, +tick.dataset.i), 350);
      return;
    }
    if (t.closest('[data-pspeak]')) return speakDay();
    const add = t.closest('[data-padd]');
    if (add) return add.dataset.padd === 'memo' ? R.newMemo() : R.newItem({ date: dayKey(sel) });
    const rdv = t.closest('[data-popen-rdv]'); if (rdv) return R.openItem(rdv.dataset.popenRdv);
    const m = t.closest('[data-popen-memo]'); if (m) return R.openMemo(m.dataset.popenMemo);
  });

  R.planAdd = () => R.newItem({ date: dayKey(sel) });
  R.renderers.push(render);
  // se met à jour quand les rendez-vous ou les tâches changent
  const prevCoach = R.coach;
  R.coach = () => { if (prevCoach) prevCoach(); if (document.body.dataset.mode === 'plan') render(); };
  render();
  setInterval(() => { if (document.body.dataset.mode === 'plan' && !document.querySelector('dialog[open]')) render(); }, 60000);
})();
