/* Mes Rendez-vous — version simple.
   Trois onglets : Aujourd'hui, Agenda, Tâches. Un bouton « + ». Une alarme par chose.
   Mêmes données qu'avant (rdv.items.v1 et rdv.memos.v1) : rien n'est perdu. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const pad = n => String(n).padStart(2, '0');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => { const [d, t = '00:00'] = String(s).split('T'); const [y, m, dd] = d.split('-').map(Number); const [h, mi] = t.split(':').map(Number); return new Date(y, m - 1, dd, h, mi); };
  const iso = d => `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const hm = d => `${d.getHours()}h${pad(d.getMinutes())}`;
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  function dayName(k) {
    const today = new Date(), d = parse(k + 'T12:00');
    if (k === dayKey(today)) return 'Aujourd’hui';
    if (k === dayKey(addDays(today, 1))) return 'Demain';
    if (k === dayKey(addDays(today, -1))) return 'Hier';
    return cap(d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }));
  }

  // ---------- Données ----------
  const KI = 'rdv.items.v1', KM = 'rdv.memos.v1';
  const load = k => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : []; } catch { return []; } };
  let items = load(KI), memos = load(KM);
  memos.forEach(m => { if (!Array.isArray(m.steps)) m.steps = []; });

  const R = window.RDV = { savers: [], tickers: [], renderers: [] };
  function saveItems() { try { localStorage.setItem(KI, JSON.stringify(items)); } catch {} R.savers.forEach(f => f('items', items)); }
  function saveMemos() { try { localStorage.setItem(KM, JSON.stringify(memos)); } catch {} R.savers.forEach(f => f('memos', memos)); }
  Object.assign(R, {
    getItems: () => items, replaceItems: l => { items = l; try { localStorage.setItem(KI, JSON.stringify(items)); } catch {} render(); },
    getMemos: () => memos, replaceMemos: l => { memos = l; memos.forEach(m => { if (!Array.isArray(m.steps)) m.steps = []; }); try { localStorage.setItem(KM, JSON.stringify(memos)); } catch {} render(); },
    saveMemos: () => { saveMemos(); render(); },
    saveChip: () => {}, checkReminders: () => check(),
  });

  const isRappel = it => it.kind === 'rappel';
  const itemAt = it => parse(it.start);
  const taskAt = m => m.planDay ? parse(m.planDay + 'T' + (m.planTime || '10:00')) : null;

  // ---------- Petit message en bas ----------
  let tt;
  function toast(text, undo) {
    const t = $('#toast');
    t.innerHTML = `<span>${esc(text)}</span>` + (undo ? '<button>Annuler</button>' : '');
    t.hidden = false;
    if (undo) t.querySelector('button').onclick = () => { undo(); t.hidden = true; render(); };
    clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, undo ? 5000 : 2600);
  }

  // ---------- Écrans ----------
  let tab = 'today', showDone = false;
  try { tab = localStorage.getItem('rdv.simple.tab') || 'today'; } catch {}
  const TITLES = { today: 'Aujourd’hui', agenda: 'Agenda', tasks: 'Tâches' };

  const CHECK = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  // Une image pour chaque ligne : on comprend sans lire
  const KIC = { rdv: '📅', rappel: '🔔', tache: '✅' };
  function iconOf(kind, x) {
    if (kind === 'rappel') return window.iconFor ? window.iconFor(x.title, '🔔') : '🔔';
    if (kind === 'tache' && x.ic) return (window.cleanIcon && window.cleanIcon(x.ic)) || x.ic;
    return window.iconFor ? window.iconFor(x.title + ' ' + (x.place || ''), KIC[kind]) : KIC[kind];
  }
  function line({ time, title, sub, kind, done, id, past, ic }) {
    return `<li class="row ${kind}${past ? ' past' : ''}" data-open="${kind}:${id}">
      <span class="ic" aria-hidden="true">${ic || KIC[kind]}</span>
      <span class="t">${time || ''}</span>
      <span class="x"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>
      ${done !== undefined ? `<button class="ok" data-done="${kind}:${id}" aria-label="C’est fait">${CHECK}</button>` : ''}
    </li>`;
  }
  const KIND = { rdv: 'Rendez-vous', rappel: 'Rappel', tache: 'Tâche' };

  function dayRows(k, withDone) {
    const now = new Date(), rows = [];
    for (const it of items) {
      if (it.done || !it.start || it.start.slice(0, 10) !== k) continue;
      const d = itemAt(it), kind = isRappel(it) ? 'rappel' : 'rdv';
      rows.push({ at: d, ic: iconOf(kind, it), time: hm(d), title: it.title, sub: KIC[kind] + ' ' + KIND[kind] + (it.place ? ' · ' + it.place : ''), kind, id: it.id, done: withDone ? false : undefined, past: d < now && kind === 'rappel' });
    }
    for (const m of memos) {
      if (m.done || m.planDay !== k) continue;
      const d = taskAt(m), nx = m.steps.find(s => !s.ok);
      rows.push({ at: d, ic: iconOf('tache', m), time: hm(d), title: m.title, sub: '✅ Tâche' + (nx ? ' · ' + nx.t : ''), kind: 'tache', id: m.id, done: withDone ? false : undefined });
    }
    return rows.sort((a, b) => a.at - b.at);
  }

  function viewToday() {
    const now = new Date(), k = dayKey(now);
    const rows = dayRows(k, true);
    const tom = dayRows(dayKey(addDays(now, 1)), false);
    let h = rows.length ? `<ul class="list">${rows.map(line).join('')}</ul>`
      : `<div class="empty"><p class="big">Rien de prévu aujourd’hui</p><p>Touchez <b>+</b> pour ajouter un rappel, une tâche ou un rendez-vous.</p></div>`;
    if (tom.length) h += `<h3 class="sec">Demain</h3><ul class="list light">${tom.map(line).join('')}</ul>`;
    return h;
  }

  function viewAgenda() {
    const today = dayKey(new Date());
    const l = items.filter(it => !it.done && it.start && it.start.slice(0, 10) >= today).sort((a, b) => a.start.localeCompare(b.start));
    if (!l.length) return `<div class="empty"><p class="big">Aucun rendez-vous à venir</p><p>Touchez <b>+</b> puis « Rendez-vous ».</p></div>`;
    const days = {};
    for (const it of l) (days[it.start.slice(0, 10)] ||= []).push(it);
    return Object.entries(days).map(([k, l]) => `<h3 class="sec">${dayName(k)}</h3><ul class="list">${l.map(it => {
      const kind = isRappel(it) ? 'rappel' : 'rdv';
      return line({ ic: iconOf(kind, it), time: hm(itemAt(it)), title: it.title, sub: KIC[kind] + ' ' + KIND[kind] + (it.place ? ' · ' + it.place : ''), kind, id: it.id, done: false });
    }).join('')}</ul>`).join('');
  }

  function viewTasks() {
    // Une tâche dont le jour prévu est passé : simplement « À faire », sans vieille date
    const today = dayKey(new Date());
    const when = m => m.planDay && m.planDay >= today ? taskAt(m) : null;
    const open = memos.filter(m => !m.done).sort((a, b) => {
      const x = when(a), y = when(b);
      if (x && y) return x - y; if (x) return -1; if (y) return 1; return (a.created || 0) - (b.created || 0);
    });
    const done = memos.filter(m => m.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
    let h = open.length ? `<ul class="list">${open.map(m => {
      const d = when(m), tot = m.steps.length, ok = m.steps.filter(s => s.ok).length;
      const w = d ? `🔔 ${dayName(m.planDay).toLowerCase()} à ${hm(d)}` : 'À faire';
      return line({ ic: iconOf('tache', m), time: '', title: m.title, sub: w + (tot ? ` · ${ok}/${tot} étapes` : ''), kind: 'tache', id: m.id, done: false });
    }).join('')}</ul>` : `<div class="empty"><p class="big">Aucune tâche en cours</p><p>Touchez <b>+</b> puis « Tâche ».</p></div>`;
    if (done.length) {
      h += `<button class="done-toggle" data-toggle-done>${showDone ? '▾' : '▸'} Terminées (${done.length})</button>`;
      if (showDone) h += `<ul class="list done">${done.map(m => `<li class="row tache fini"><span class="x"><b>${esc(m.title)}</b></span>
          <button class="small" data-undo="${m.id}">Remettre</button><button class="small red" data-trash="${m.id}" aria-label="Effacer">🗑</button></li>`).join('')}</ul>
          <button class="link red clear" data-clear>Effacer toutes les terminées</button>`;
    }
    return h;
  }

  function render() {
    $('#title').textContent = TITLES[tab];
    $('#date').textContent = cap(new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }));
    document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    $('#view').innerHTML = tab === 'agenda' ? viewAgenda() : tab === 'tasks' ? viewTasks() : viewToday();
    const n = memos.filter(m => !m.done).length, c = $('#tcount');
    c.hidden = !n; c.textContent = n;
    $('#bell').hidden = !('Notification' in window) || Notification.permission !== 'default';
  }

  document.querySelector('.tabs').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]'); if (!b) return;
    tab = b.dataset.tab; try { localStorage.setItem('rdv.simple.tab', tab); } catch {}
    render(); scrollTo(0, 0);
  });

  function markDone(kind, id) {
    if (kind === 'tache') {
      const m = memos.find(x => x.id === id); if (!m) return;
      const before = m.steps.map(s => s.ok);
      m.done = true; m.doneAt = Date.now(); m.steps.forEach(s => { s.ok = true; }); saveMemos();
      toast(`Fait : ${m.title}`, () => { m.done = false; m.doneAt = null; m.steps.forEach((s, i) => { s.ok = before[i]; }); saveMemos(); });
    } else {
      const it = items.find(x => x.id === id); if (!it) return;
      it.done = true; saveItems();
      toast(`Fait : ${it.title}`, () => { it.done = false; saveItems(); });
    }
    render();
  }

  $('#view').addEventListener('click', e => {
    const d = e.target.closest('[data-done]');
    if (d) { const [k, id] = d.dataset.done.split(':'); const li = d.closest('li'); li.classList.add('bye'); setTimeout(() => markDone(k, id), 250); return; }
    if (e.target.closest('[data-toggle-done]')) { showDone = !showDone; return render(); }
    const u = e.target.closest('[data-undo]');
    if (u) { const m = memos.find(x => x.id === u.dataset.undo); if (m) { m.done = false; m.doneAt = null; if (m.steps.length && m.steps.every(s => s.ok)) m.steps[m.steps.length - 1].ok = false; saveMemos(); render(); toast('Remise dans la liste'); } return; }
    const t = e.target.closest('[data-trash]');
    if (t) { const m = memos.find(x => x.id === t.dataset.trash); if (!m) return; memos = memos.filter(x => x !== m); saveMemos(); render(); toast(`Effacée : ${m.title}`, () => { memos.push(m); saveMemos(); }); return; }
    if (e.target.closest('[data-clear]')) {
      const gone = memos.filter(m => m.done); memos = memos.filter(m => !m.done); saveMemos(); render();
      toast(`${gone.length} tâche${gone.length > 1 ? 's' : ''} effacée${gone.length > 1 ? 's' : ''}`, () => { memos = memos.concat(gone); saveMemos(); });
      return;
    }
    const o = e.target.closest('[data-open]'); if (o) { const [k, id] = o.dataset.open.split(':'); openSheet(k, id); }
  });

  // ---------- Ajouter / modifier ----------
  const dlg = $('#sheet'), form = $('#form');
  let kind = 'rappel', editing = null;
  const CHIPS = {
    rappel: [['15', 'Dans 15 min'], ['60', 'Dans 1 h'], ['soir', 'Ce soir 19h'], ['demain', 'Demain 9h']],
    tache: [['auj', 'Aujourd’hui 15h'], ['demain', 'Demain 10h'], ['none', 'Sans date']],
    rdv: [['auj', 'Aujourd’hui'], ['demain', 'Demain'], ['apres', 'Après-demain']],
  };
  function setWhen(d) { $('#day').value = d ? dayKey(d) : ''; $('#time').value = d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : ''; }
  function chipDate(k) {
    const n = new Date(); n.setSeconds(0, 0);
    const at = (d, h, m = 0) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x; };
    if (/^\d+$/.test(k)) return new Date(n.getTime() + k * 6e4);
    if (k === 'soir') { const x = at(n, 19); return x > n ? x : addDays(x, 1); }
    if (kind === 'rappel' && k === 'demain') return at(addDays(n, 1), 9);
    if (kind === 'tache') return k === 'auj' ? at(n, 15) : at(addDays(n, 1), 10);
    // rendez-vous : on garde l'heure déjà écrite
    const [h, mi] = ($('#time').value || '10:00').split(':').map(Number);
    return at(addDays(n, k === 'auj' ? 0 : k === 'demain' ? 1 : 2), h, mi);
  }
  function setKind(k) {
    kind = k;
    document.querySelectorAll('[data-kind]').forEach(b => b.classList.toggle('on', b.dataset.kind === k));
    $('#chips').innerHTML = CHIPS[k].map(([v, t]) => `<button type="button" data-chip="${v}">${t}</button>`).join('');
    $('#rdv-extra').hidden = k !== 'rdv';
    $('#task-extra').hidden = k !== 'tache';
    $('#what').placeholder = k === 'rdv' ? 'Ex : dentiste' : k === 'tache' ? 'Ex : faire le devis' : 'Ex : appeler Karim';
  }
  $('#kinds').addEventListener('click', e => { const b = e.target.closest('[data-kind]'); if (b && !editing) setKind(b.dataset.kind); });
  $('#chips').addEventListener('click', e => {
    const b = e.target.closest('[data-chip]'); if (!b) return;
    document.querySelectorAll('[data-chip]').forEach(x => x.classList.toggle('on', x === b));
    if (b.dataset.chip === 'none') return setWhen(null);
    setWhen(chipDate(b.dataset.chip));
  });

  function openSheet(k, id) {
    form.reset(); editing = null;
    $('#steps').innerHTML = '';
    if (id) {
      editing = { k, id };
      const x = k === 'tache' ? memos.find(m => m.id === id) : items.find(it => it.id === id);
      if (!x) return;
      setKind(k);
      $('#what').value = x.title;
      if (k === 'tache') {
        setWhen(taskAt(x)); $('#notes').value = x.notes || '';
        $('#steps').innerHTML = x.steps.length ? `<p class="lbl">Étapes</p>` + x.steps.map((s, i) => `<label class="step"><input type="checkbox" data-step="${i}" ${s.ok ? 'checked' : ''}> <span>${esc(s.t)}</span></label>`).join('') : '';
        const ups = (x.updates || []).slice().sort((a, b) => b.at - a.at);
        if (ups.length) $('#steps').innerHTML += `<p class="lbl">Modifications</p>` + ups.map(u => `<p class="up"><small>${new Date(u.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</small> ${esc(u.t)}</p>`).join('');
      } else {
        setWhen(itemAt(x)); $('#place').value = x.place || '';
        $('#remind').value = String([0, 10, 30, 60, 1440, -1].includes(+x.remind) ? x.remind : 30);
      }
    } else {
      setKind(k || 'rappel');
      if (kind === 'rappel') setWhen(chipDate('15'));
      else if (kind === 'tache') setWhen(null);
      else { const d = new Date(); d.setHours(d.getHours() + 1, 0, 0, 0); setWhen(d); $('#remind').value = '30'; }
    }
    $('#kinds').hidden = !!editing;
    $('#sheet-title').hidden = !editing;
    $('#sheet-title').textContent = editing ? KIC[k] + ' ' + KIND[k] : '';
    $('#del').hidden = !editing;
    dlg.showModal();
    if (!editing) setTimeout(() => $('#what').focus(), 50);
  }
  $('#add').addEventListener('click', () => openSheet(tab === 'agenda' ? 'rdv' : tab === 'tasks' ? 'tache' : 'rappel'));
  $('#cancel').addEventListener('click', () => { stopMic(); dlg.close(); });

  form.addEventListener('submit', e => {
    e.preventDefault(); stopMic();
    const title = $('#what').value.trim();
    if (!title) { $('#what').focus(); return toast('Écrivez d’abord ce qu’il faut faire'); }
    const day = $('#day').value, time = $('#time').value || (kind === 'tache' ? '10:00' : '09:00');
    if (kind !== 'tache' && !day) return toast('Choisissez le jour');
    if (kind === 'tache') {
      const data = { title, notes: $('#notes').value.trim(), planDay: day, planTime: day ? time : '' };
      if (editing) {
        const m = memos.find(x => x.id === editing.id);
        if (m.planDay !== data.planDay || m.planTime !== data.planTime) m.planFired = '';
        document.querySelectorAll('[data-step]').forEach(c => { const s = m.steps[+c.dataset.step]; if (s) s.ok = c.checked; });
        Object.assign(m, data);
      } else memos.push({ id: uid(), created: Date.now(), done: false, steps: [], deadline: '', time: '09:00', daily: false, advice: '', ...data });
      saveMemos();
    } else {
      const start = `${day}T${time}`;
      if (!editing && kind === 'rappel' && parse(start) <= new Date()) return toast('Cette heure est déjà passée');
      const data = kind === 'rappel' ? { title, start, kind: 'rappel', remind: 0 } : { title, start, place: $('#place').value.trim(), remind: +$('#remind').value };
      if (editing) {
        const it = items.find(x => x.id === editing.id);
        if (it.start !== data.start || it.remind !== data.remind) { it.notified = false; it.snooze = null; }
        Object.assign(it, data);
      } else items.push({ id: uid(), duration: kind === 'rappel' ? 5 : 60, cat: 'perso', person: '', notes: '', done: false, notified: false, ...data });
      saveItems();
    }
    dlg.close(); render();
    const d = kind === 'tache' ? (day ? parse(`${day}T${time}`) : null) : parse(`${day}T${time}`);
    toast(d ? `Enregistré · ${dayName(dayKey(d)).toLowerCase()} à ${hm(d)}` : 'Enregistré');
    askNotif();
  });

  $('#del').addEventListener('click', () => {
    if (!editing) return;
    const { k, id } = editing;
    if (k === 'tache') {
      const m = memos.find(x => x.id === id); memos = memos.filter(x => x !== m); saveMemos();
      toast(`Supprimé : ${m.title}`, () => { memos.push(m); saveMemos(); });
    } else {
      const it = items.find(x => x.id === id); items = items.filter(x => x !== it); saveItems();
      toast(`Supprimé : ${it.title}`, () => { items.push(it); saveItems(); });
    }
    dlg.close(); render();
  });

  // ---------- Dicter ----------
  let rec = null, cdict = null;
  function stopMic() { try { rec && rec.stop(); } catch {} try { cdict && cdict.stop(); } catch {} rec = null; $('#mic').classList.remove('on'); }
  const addText = t => { t = String(t || '').trim(); if (!t) return; const w = $('#what'); w.value = (w.value.trim() ? w.value.trim() + ' ' : '') + t; };
  $('#mic').addEventListener('click', async () => {
    if ($('#mic').classList.contains('on')) return stopMic();
    if (window.claude && window.claude.use) {
      try {
        cdict = cdict || await window.claude.use('dictation');
        cdict.onFinal(({ text }) => addText(text));
        cdict.onState(({ state }) => { if (state === 'idle') $('#mic').classList.remove('on'); });
        await cdict.start(); $('#mic').classList.add('on'); return;
      } catch { cdict = null; }
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { $('#what').focus(); return toast('Touchez le micro du clavier pour dicter'); }
    rec = new SR(); rec.lang = 'fr-FR'; rec.interimResults = false;
    rec.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) addText(e.results[i][0].transcript); };
    rec.onend = () => { rec = null; $('#mic').classList.remove('on'); };
    rec.onerror = () => { $('#what').focus(); toast('Touchez le micro du clavier pour dicter'); };
    try { rec.start(); $('#mic').classList.add('on'); } catch { toast('Touchez le micro du clavier pour dicter'); }
  });

  // ---------- Alarme ----------
  let swReg = null;
  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && window.top === window) navigator.serviceWorker.ready.then(r => { swReg = r; }).catch(() => {});
  function askNotif() { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().then(render).catch(() => {}); }
  $('#bell').addEventListener('click', askNotif);
  function notify(title, body, tag) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const opt = { body, tag, icon: 'icon-192.png', requireInteraction: true, vibrate: [300, 150, 300] };
    try { if (swReg) swReg.showNotification(title, opt); else new Notification(title, opt); } catch {}
  }
  function beep() {
    try {
      const a = new (window.AudioContext || window.webkitAudioContext)();
      [0, .35, .7, 1.2, 1.55, 1.9].forEach(t => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; o.connect(g); g.connect(a.destination); g.gain.setValueAtTime(.0001, a.currentTime + t); g.gain.exponentialRampToValueAtTime(.3, a.currentTime + t + .02); g.gain.exponentialRampToValueAtTime(.0001, a.currentTime + t + .25); o.start(a.currentTime + t); o.stop(a.currentTime + t + .3); });
    } catch {}
    try { navigator.vibrate && navigator.vibrate([400, 200, 400]); } catch {}
  }
  let tts = null;
  async function speak(text) {
    try { if (window.claude && window.claude.use) { tts = tts || await window.claude.use('tts'); await tts.speak([{ text, id: 'a' }], { language: 'fr' }); return; } } catch {}
    try { const u = new SpeechSynthesisUtterance(text); u.lang = 'fr-FR'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch {}
  }

  const queue = []; let cur = null;
  function show() {
    if (cur || !queue.length) return;
    cur = queue.shift();
    $('#alarm-k').textContent = cur.k; $('#alarm-msg').textContent = cur.msg; $('#alarm-sub').textContent = cur.sub;
    $('#alarm').hidden = false; beep(); speak(cur.k.replace(/^\S+\s/, '') + ' : ' + cur.msg);
  }
  function closeAlarm(later) { const c = cur; cur = null; $('#alarm').hidden = true; if (c) (later ? c.later : c.ok)(); render(); show(); }
  $('#alarm-ok').addEventListener('click', () => closeAlarm(false));
  $('#alarm-later').addEventListener('click', () => { closeAlarm(true); toast('Je vous le redis dans 10 minutes'); });

  function check() {
    const now = new Date(); let ci = false, cm = false;
    for (const it of items) {
      if (it.done || it.notified || it.remind < 0 || !it.start) continue;
      const start = itemAt(it), at = it.snooze ? new Date(it.snooze) : new Date(start - (+it.remind || 0) * 6e4);
      if (at > now) continue;
      it.notified = true; ci = true;
      if (!isRappel(it) && now - start > 3600e3) continue; // rendez-vous déjà passé : pas d'alarme en retard
      const rap = isRappel(it), id = it.id;
      const sub = rap ? `Prévu à ${hm(start)}` : `${dayName(dayKey(start))} à ${hm(start)}${it.place ? ' · ' + it.place : ''}`;
      notify((rap ? '🔔 ' : '📅 ') + it.title, sub, id);
      queue.push({ k: rap ? '🔔 Rappel' : '📅 Rendez-vous', msg: it.title, sub,
        ok: () => { const x = items.find(y => y.id === id); if (x && rap) { x.done = true; saveItems(); } },
        later: () => { const x = items.find(y => y.id === id); if (x) { x.snooze = Date.now() + 10 * 6e4; x.notified = false; saveItems(); } } });
    }
    for (const m of memos) {
      const at = taskAt(m); if (m.done || !at) continue;
      const key = m.planDay + ' ' + (m.planTime || '10:00');
      if (m.planFired === key || at > now) continue;
      m.planFired = key; cm = true;
      if (now - at > 3600e3) continue; // l'appli était fermée : pas d'alarme en retard
      const id = m.id, nx = m.steps.find(s => !s.ok);
      notify('✅ ' + m.title, nx ? 'Commencer par : ' + nx.t : 'C’est le moment', 'task-' + id);
      queue.push({ k: '✅ Tâche', msg: m.title, sub: nx ? 'Commencer par : ' + nx.t : 'C’est le moment',
        ok: () => {},
        later: () => { const x = memos.find(y => y.id === id); if (x) { const d = new Date(Date.now() + 10 * 6e4); x.planDay = dayKey(d); x.planTime = `${pad(d.getHours())}:${pad(d.getMinutes())}`; x.planFired = ''; saveMemos(); } } });
    }
    if (ci) saveItems();
    if (cm) saveMemos();
    if (ci || cm) render();
    show();
  }
  setInterval(check, 15000);
  setInterval(() => { if (!dlg.open) render(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); check(); } });
  navigator.serviceWorker?.addEventListener('message', e => { if (e.data && e.data.open) { const id = String(e.data.open).replace(/^task-/, ''); if (memos.some(m => m.id === id)) openSheet('tache', id); } });

  render();
  window.addEventListener('load', check);
})();
