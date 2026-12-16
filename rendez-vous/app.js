/* Mes Rendez-vous — tout est enregistré dans le téléphone / l'ordinateur (localStorage). */
(() => {
  'use strict';
  const RDV = window.RDV = window.RDV || { tickers: [], backups: [], openers: [], renderers: [], savers: [] };

  const KEY = 'rdv.items.v1';
  const CATS = [
    { id: 'perso', label: 'Perso', c: '#4f46e5' },
    { id: 'travail', label: 'Travail', c: '#0891b2' },
    { id: 'sante', label: 'Santé', c: '#dc2626' },
    { id: 'famille', label: 'Famille', c: '#16a34a' },
    { id: 'admin', label: 'Admin', c: '#d97706' },
    { id: 'autre', label: 'Autre', c: '#7c3aed' },
  ];
  const catOf = id => CATS.find(c => c.id === id) || CATS[0];

  const $ = s => document.querySelector(s);
  const pad = n => String(n).padStart(2, '0');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const timeKey = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const parseStart = s => { const [d, t] = s.split('T'); const [y, m, dd] = d.split('-').map(Number); const [h, mi] = t.split(':').map(Number); return new Date(y, m - 1, dd, h, mi); };
  const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const fmtDay = d => d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const fmtTime = d => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---------- Données ----------
  let items = load();
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } }
  function persistItems() {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch {}
    for (const fn of RDV.savers) fn('items', items);
  }
  function save() { persistItems(); render(); }
  const sorted = () => items.slice().sort((a, b) => a.start.localeCompare(b.start));
  const remindAt = it => it.remind < 0 ? null : new Date(parseStart(it.start).getTime() - it.remind * 60000);
  const endOf = it => new Date(parseStart(it.start).getTime() + (it.duration || 60) * 60000);

  // ---------- État de l'écran ----------
  let view = 'upcoming';
  let selDay = startOfDay(new Date());
  let weekStart = mondayOf(selDay);
  let editingId = null;
  let formCat = 'perso';
  function mondayOf(d) { const x = startOfDay(d); return addDays(x, -((x.getDay() + 6) % 7)); }

  // ---------- Ajout rapide en langage naturel ----------
  const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
  const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  function parseQuick(raw) {
    let text = ' ' + raw + ' ';
    let n = norm(text);
    const today = startOfDay(new Date());
    let date = null, hour = null, min = 0;
    const cut = re => { const m = n.match(re); if (m) { text = text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length); n = norm(text); } return m; };

    // Heure : 14h, 14h30, 14:30, 9 h 15, midi, minuit
    let m = cut(/\s(?:a\s|vers\s)?(\d{1,2})\s*(?:h|:)\s*(\d{2})?(?=\W)/);
    if (m && +m[1] < 24) { hour = +m[1]; min = m[2] ? +m[2] : 0; }
    else if ((m = cut(/\s(?:a\s)?midi(?=\W)/))) hour = 12;
    else if ((m = cut(/\s(?:a\s)?minuit(?=\W)/))) hour = 0;

    // Date
    if (cut(/\s(?:apres-demain|apres demain)(?=\W)/)) date = addDays(today, 2);
    else if (cut(/\sdemain(?=\W)/)) date = addDays(today, 1);
    else if (cut(/\s(?:aujourd'hui|aujourd’hui|auj|ce soir|ce matin|cet apres-midi)(?=\W)/)) date = today;
    else if ((m = cut(/\s(?:le\s)?(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?(?=\W)/))) {
      let y = m[3] ? +m[3] : today.getFullYear(); if (y < 100) y += 2000;
      date = new Date(y, +m[2] - 1, +m[1]);
      if (!m[3] && date < today) date.setFullYear(y + 1);
    } else if ((m = cut(new RegExp('\\s(?:le\\s)?(\\d{1,2})(?:er)?\\s(' + MONTHS.join('|') + ')(?:\\s(\\d{4}))?(?=\\W)')))) {
      let y = m[3] ? +m[3] : today.getFullYear();
      date = new Date(y, MONTHS.indexOf(m[2]), +m[1]);
      if (!m[3] && date < today) date.setFullYear(y + 1);
    } else if ((m = cut(new RegExp('\\s(?:ce\\s|le\\s)?(' + WEEKDAYS.join('|') + ')(?:\\sprochain)?(?=\\W)')))) {
      const target = WEEKDAYS.indexOf(m[1]);
      let diff = (target - today.getDay() + 7) % 7;
      if (diff === 0 && /prochain/.test(m[0])) diff = 7;
      date = addDays(today, diff);
      if (diff === 0 && hour !== null && new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, min) < new Date()) date = addDays(today, 7);
    }

    if (!date && hour !== null) {
      date = today;
      if (new Date(today.getFullYear(), today.getMonth(), today.getDate(), hour, min) < new Date()) date = addDays(today, 1);
    }

    let title = text.replace(/\s+/g, ' ').trim().replace(/^(?:a|à|le|la|rdv|rendez-vous)\s+/i, '').replace(/\s+(?:a|à|le)$/i, '').trim();
    let person = '';
    const pm = title.match(/\s+avec\s+(.+)$/i);
    if (pm) { person = pm[1].trim(); title = title.slice(0, pm.index).trim() || 'Rendez-vous'; }
    if (title) title = title[0].toUpperCase() + title.slice(1);
    return { title, person, date, hour, min };
  }

  function describeQuick(p) {
    if (!p.title && !p.date) return '';
    const parts = [];
    parts.push(p.title ? `« ${p.title} »` : '« Rendez-vous »');
    if (p.person) parts.push(`avec ${p.person}`);
    if (p.date) parts.push(fmtDay(p.date));
    if (p.hour !== null) parts.push('à ' + pad(p.hour) + 'h' + pad(p.min));
    else parts.push('— heure à choisir');
    return '→ ' + parts.join(' ');
  }

  $('#quick-input').addEventListener('input', e => {
    $('#quick-preview').textContent = e.target.value.trim() ? describeQuick(parseQuick(e.target.value)) : '';
  });

  $('#quick').addEventListener('submit', e => {
    e.preventDefault();
    const raw = $('#quick-input').value.trim();
    if (!raw) return openForm();
    const p = parseQuick(raw);
    const draft = {
      title: p.title || 'Rendez-vous', person: p.person,
      date: dayKey(p.date || selDay), time: p.hour !== null ? `${pad(p.hour)}:${pad(p.min)}` : '',
    };
    $('#quick-input').value = ''; $('#quick-preview').textContent = '';
    if (p.hour === null) return openForm(null, draft); // il manque l'heure : on ouvre le formulaire
    const it = newItem({ title: draft.title, person: draft.person, start: `${draft.date}T${draft.time}` });
    items.push(it); save();
    toast(`Ajouté : ${it.title}, ${fmtDay(parseStart(it.start))} à ${fmtTime(parseStart(it.start))}`, () => openForm(it.id));
    askNotifOnce();
  });

  function newItem(o) {
    return { id: uid(), title: '', start: '', duration: 60, person: '', place: '', cat: 'perso', remind: 30, notes: '', done: false, notified: false, ...o };
  }

  // ---------- Formulaire ----------
  const dlg = $('#dlg'), form = $('#form');

  function renderCats() {
    $('#cats').innerHTML = CATS.map(c => `<button type="button" data-cat="${c.id}" style="--c:${c.c}" class="${c.id === formCat ? 'sel' : ''}">${c.label}</button>`).join('');
  }
  $('#cats').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (b) { formCat = b.dataset.cat; renderCats(); } });

  function openForm(id = null, draft = {}) {
    editingId = id;
    const it = id ? items.find(x => x.id === id) : null;
    form.reset();
    const now = new Date();
    const defTime = `${pad(Math.min(now.getHours() + 1, 23))}:00`;
    const f = form.elements;
    f.title.value = it?.title ?? draft.title ?? '';
    f.date.value = it ? it.start.slice(0, 10) : (draft.date || dayKey(selDay));
    f.time.value = it ? it.start.slice(11, 16) : (draft.time || defTime);
    f.duration.value = String(it?.duration ?? 60);
    f.person.value = it?.person ?? draft.person ?? '';
    f.place.value = it?.place ?? '';
    f.remind.value = String(it?.remind ?? 30);
    f.notes.value = it?.notes ?? '';
    formCat = it?.cat ?? 'perso';
    renderCats();
    $('#form-title').textContent = it ? 'Modifier le rendez-vous' : 'Nouveau rendez-vous';
    $('#edit-actions').hidden = !it;
    dlg.showModal();
    if (!it && !f.title.value) f.title.focus();
    else if (!draft.time && !it) f.time.focus();
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    const f = form.elements;
    const data = {
      title: f.title.value.trim(), start: `${f.date.value}T${f.time.value}`, duration: +f.duration.value,
      person: f.person.value.trim(), place: f.place.value.trim(), cat: formCat, remind: +f.remind.value, notes: f.notes.value.trim(),
    };
    if (editingId) {
      const it = items.find(x => x.id === editingId);
      if (it.start !== data.start || it.remind !== data.remind) { data.notified = false; data.snooze = null; }
      Object.assign(it, data);
    } else {
      items.push(newItem(data));
    }
    selDay = startOfDay(parseStart(data.start)); weekStart = mondayOf(selDay);
    dlg.close(); save(); toast('Enregistré ✔'); askNotifOnce();
  });
  $('#btn-cancel').addEventListener('click', () => dlg.close());
  $('#btn-delete').addEventListener('click', () => {
    const removed = items.find(x => x.id === editingId);
    items = items.filter(x => x.id !== editingId);
    dlg.close(); save();
    toast('Supprimé', () => { items.push(removed); save(); }, 'Annuler');
  });

  // Bouton « agenda du téléphone » (ajouté dynamiquement dans le formulaire)
  const icsBtn = document.createElement('button');
  icsBtn.type = 'button'; icsBtn.id = 'btn-ics'; icsBtn.className = 'btn'; icsBtn.textContent = '📅 Agenda du téléphone';
  icsBtn.title = 'Ajoute aussi ce rendez-vous dans l\u2019agenda du téléphone (rappel même si l\u2019appli est fermée)';
  $('#edit-actions').prepend(icsBtn); $('#btn-delete').style.marginLeft = 'auto';
  icsBtn.addEventListener('click', () => { const it = items.find(x => x.id === editingId); if (it) downloadICS([it]); });

  // ---------- Affichage ----------
  function render() {
    renderHeader(); renderWeek(); renderSummary(); renderList();
    if (RDV.coach) RDV.coach();
    if (RDV.renderRappels) RDV.renderRappels();
  }

  function renderHeader() {
    $('#today-label').textContent = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const on = 'Notification' in window && Notification.permission === 'granted';
    const b = $('#btn-notif');
    b.innerHTML = on ? ic('bell') : ic('belloff') + '<span>Activer les alarmes</span>';
    b.title = on ? 'Alarmes activées' : 'Activer les alarmes';
    b.classList.toggle('on', on);
  }

  function renderWeek() {
    const today = dayKey(new Date());
    const byDay = {};
    for (const it of items) (byDay[it.start.slice(0, 10)] ||= []).push(it);
    let html = '';
    for (let i = 0; i < 7; i++) {
      const d = addDays(weekStart, i), k = dayKey(d);
      const dots = (byDay[k] || []).slice(0, 4).map(it => `<i style="background:${catOf(it.cat).c}"></i>`).join('');
      html += `<button data-day="${k}" class="${k === today ? 'today' : ''} ${k === dayKey(selDay) && view === 'day' ? 'sel' : ''}">
        <span class="wd">${d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')}</span>
        <span class="dn">${d.getDate()}</span><span class="dots">${dots}</span></button>`;
    }
    $('#week').innerHTML = `<button data-nav="-7" aria-label="Semaine précédente">‹</button>${html}<button data-nav="7" aria-label="Semaine suivante">›</button>`;
    $('#week').style.gridTemplateColumns = '28px repeat(7, 1fr) 28px';
  }
  $('#week').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.nav) { weekStart = addDays(weekStart, +b.dataset.nav); renderWeek(); return; }
    selDay = startOfDay(parseStart(b.dataset.day + 'T00:00')); setView('day');
  });

  function relative(ms) {
    const min = Math.round(ms / 60000);
    if (min < 1) return 'maintenant';
    if (min < 60) return `dans ${min} min`;
    const h = Math.floor(min / 60), r = min % 60;
    if (h < 24) return `dans ${h} h${r ? ' ' + pad(r) : ''}`;
    const d = Math.round(h / 24);
    return d === 1 ? 'demain' : `dans ${d} jours`;
  }

  function renderSummary() {
    const now = new Date(), tk = dayKey(now);
    const todays = items.filter(it => it.start.startsWith(tk) && !it.done);
    const next = sorted().find(it => !it.done && endOf(it) > now);
    let html = `<strong>${todays.length === 0 ? 'Rien de prévu aujourd\u2019hui' : todays.length === 1 ? '1 rendez-vous aujourd\u2019hui' : todays.length + ' rendez-vous aujourd\u2019hui'}</strong>`;
    if (next) {
      const s = parseStart(next.start);
      const when = s <= now ? 'en cours' : relative(s - now);
      html += `<p>Prochain : <b>${esc(next.title)}</b>${next.person ? ' avec ' + esc(next.person) : ''} — ${dayKey(s) === tk ? 'aujourd\u2019hui' : fmtDay(s)} à ${fmtTime(s)} (${when})</p>`;
    } else html += `<p>Aucun rendez-vous à venir. Ajoutez-en un avec le bouton ＋</p>`;
    $('#summary').innerHTML = html;
  }

  function card(it) {
    const s = parseStart(it.start), now = new Date(), c = catOf(it.cat);
    let badge = '';
    if (!it.done) {
      const diff = s - now;
      if (diff <= 0 && endOf(it) > now) badge = '<span class="badge now">En cours</span>';
      else if (diff > 0 && diff < 2 * 3600e3) badge = `<span class="badge soon">${relative(diff)}</span>`;
    }
    const meta = [it.person && `<span>${ic('person')}${esc(it.person)}</span>`, it.place && `<span>${ic('pin')}${esc(it.place)}</span>`, it.remind >= 0 && !it.done && `<span>${ic('bell')}rappel</span>`].filter(Boolean).join('');
    const end = new Date(s.getTime() + (it.duration || 60) * 6e4);
    return `<li class="arow ${it.done ? 'done' : ''}" style="--c:${c.c}" data-id="${it.id}">
      <div class="a-time"><b>${fmtTime(s)}</b><small>${fmtTime(end)}</small></div>
      <span class="a-bar"></span>
      <div class="a-body"><div class="a-title"><span class="ic-rdv">${window.iconFor(it.title + ' ' + (it.place || ''), '📅')}</span>${esc(it.title)}</div>
        <small class="a-meta"><span class="a-cat">${c.label}</span>${meta}</small>
        ${it.notes ? `<div class="a-notes">${esc(it.notes)}</div>` : ''}${badge}</div>
      <button class="tr-tick${it.done ? ' on' : ''}" data-done="${it.id}" aria-label="${it.done ? 'Pas encore fait' : 'Marquer comme fait'}">${ic('check')}</button>
    </li>`;
  }

  function matches(it, q) {
    if (!q) return true;
    return norm([it.title, it.person, it.place, it.notes, catOf(it.cat).label].join(' ')).includes(q);
  }

  function renderList() {
    const q = norm($('#search').value.trim());
    const now = new Date(), today = startOfDay(now);
    let list = sorted().filter(it => it.kind !== 'rappel' && matches(it, q));
    let empty = '';
    if (view === 'upcoming') { list = list.filter(it => endOf(it) > now || (it.start.slice(0, 10) === dayKey(today))); empty = 'Aucun rendez-vous à venir.'; }
    else if (view === 'day') { list = list.filter(it => it.start.startsWith(dayKey(selDay))); empty = `Rien de prévu ${fmtDay(selDay)}.`; }
    else { list = list.filter(it => endOf(it) <= now && it.start.slice(0, 10) !== dayKey(today)).reverse(); empty = 'Aucun rendez-vous passé.'; }

    if (!list.length) {
      $('#list').innerHTML = `<div class="empty"><div class="big">🗓️</div><p>${q ? 'Aucun résultat.' : empty}</p></div>`;
      return;
    }
    // Les rendez-vous marqués « fait » quittent la liste et passent en bas
    const doneL = view === 'past' ? [] : list.filter(it => it.done);
    if (view !== 'past') list = list.filter(it => !it.done);
    const doneHtml = doneL.length ? `<h3 class="tgroup tdone-h">${ic('done')}Faits<span>${doneL.length}</span><button class="tg-clear" data-clear-done>Tout effacer</button></h3><ul class="tlist alist tdone">${doneL.slice().reverse().map(card).join('')}</ul>` : '';
    const groups = [];
    for (const it of list) {
      const k = it.start.slice(0, 10);
      if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, l: [] });
      groups[groups.length - 1].l.push(it);
    }
    $('#list').innerHTML = groups.map(g => {
      const d = parseStart(g.k + 'T00:00'), diffDays = Math.round((d - today) / 864e5);
      const tag = diffDays === 0 ? 'Aujourd\u2019hui' : diffDays === 1 ? 'Demain' : diffDays === -1 ? 'Hier' : '';
      const day = fmtDay(d).replace(/^\w/, x => x.toUpperCase());
      return `<h3 class="tgroup${diffDays === 0 ? ' today' : ''}">${tag ? tag + ' · ' + day.replace(/^\S+ /, '') : day}<span>${g.l.length} rendez-vous</span></h3><ul class="tlist alist">${g.l.map(card).join('')}</ul>`;
    }).join('') + (groups.length ? '' : '<div class="empty"><p>Plus rien à venir. Tout est fait !</p></div>') + doneHtml;
  }

  $('#list').addEventListener('click', e => {
    if (e.target.closest('[data-clear-done]')) return RDV.clearDoneItems();
    const d = e.target.closest('[data-done]');
    if (d) { const it = items.find(x => x.id === d.dataset.done); it.done = !it.done; save(); return; }
    const c = e.target.closest('[data-id]'); if (c) openForm(c.dataset.id);
  });
  $('#search').addEventListener('input', renderList);

  function setView(v) {
    view = v;
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === v));
    if (v === 'day') { weekStart = mondayOf(selDay); document.querySelector('.tab[data-view="day"]').textContent = fmtDay(selDay).replace(/^\w/, c => c.toUpperCase()); }
    else document.querySelector('.tab[data-view="day"]').textContent = 'Jour choisi';
    render();
  }
  document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => setView(t.dataset.view)));
  $('#fab').addEventListener('click', () => { const m = document.body.dataset.mode; if (m === 'rdv') openForm(); else if (m === 'plan' && RDV.planAdd) RDV.planAdd(); });

  // ---------- Rappels ----------
  let swReg = null;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(r => { swReg = r; }).catch(() => {});

  let asked = false;
  function askNotifOnce() {
    if (asked || !('Notification' in window) || Notification.permission !== 'default') return;
    asked = true; Notification.requestPermission().then(renderHeader);
  }
  $('#btn-notif').addEventListener('click', async () => {
    if (!('Notification' in window)) return toast('Ce navigateur ne gère pas les notifications. Les rappels s\u2019afficheront quand l\u2019appli est ouverte. Astuce : utilisez « 📅 Agenda du téléphone » dans un rendez-vous.');
    if (Notification.permission === 'denied') return toast('Les notifications sont bloquées. Autorisez-les dans les réglages du navigateur pour ce site.');
    const p = await Notification.requestPermission();
    renderHeader();
    if (p === 'granted') notify('Rappels activés ✔', 'Vous serez prévenu avant vos rendez-vous.', 'test');
  });

  function notify(title, body, tag) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const opts = { body, tag, icon: 'icon-192.png', badge: 'icon-192.png', requireInteraction: true, vibrate: [200, 100, 200] };
    if (swReg && swReg.showNotification) swReg.showNotification(title, opts).catch(() => { try { new Notification(title, opts); } catch {} });
    else { try { new Notification(title, opts); } catch {} }
  }

  function beep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.35, 0.7].forEach(t => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.25);
        o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.3);
      });
    } catch {}
  }

  const queue = [];
  let showing = null;
  function checkReminders() {
    const now = new Date();
    let changed = false;
    for (const it of items) {
      if (it.done || it.remind < 0 || it.notified) continue;
      const at = it.snooze ? new Date(it.snooze) : remindAt(it);
      if (!at || at > now) continue;
      const rap = it.kind === 'rappel';
      if (!rap && endOf(it) < now) { it.notified = true; changed = true; continue; } // trop tard, déjà fini
      it.notified = true; changed = true;
      if (rap) { // 🔔 Rappel rapide : le message, et c'est tout
        const id = it.id;
        notify('🔔 ' + it.title, 'Rappel de ' + fmtTime(parseStart(it.start)), it.id);
        queue.push({ title: '🔔 Rappel', html: `<p class="rap-msg">${esc(it.title)}</p><p class="muted">Prévu à ${fmtTime(parseStart(it.start))}</p>`, snoozeLabel: 'Encore dans 10 min',
          onOk: () => { const x = items.find(y => y.id === id); if (x) { x.done = true; persistItems(); render(); } },
          onSnooze: () => { const x = items.find(y => y.id === id); if (x) { x.snooze = Date.now() + 10 * 60000; x.notified = false; persistItems(); render(); } toast('Je vous le redis dans 10 minutes'); } });
        if (RDV.speak) setTimeout(() => RDV.speak('Rappel : ' + it.title), 600);
        continue;
      }
      const s = parseStart(it.start);
      const when = s <= now ? 'maintenant' : relative(s - now);
      const body = `${fmtTime(s)} (${when})${it.person ? ' · avec ' + it.person : ''}${it.place ? ' · ' + it.place : ''}${it.notes ? '\n' + it.notes : ''}`;
      notify(window.iconFor(it.title + ' ' + (it.place || ''), '⏰') + ' ' + it.title, body, it.id);
      const id = it.id;
      queue.push({ title: window.iconFor(it.title + ' ' + (it.place || ''), '⏰') + ' ' + it.title, body, snoozeLabel: 'Me rappeler dans 10 min',
        onSnooze: () => {
          const x = items.find(y => y.id === id);
          if (x) { x.snooze = Date.now() + 10 * 60000; x.notified = false; persistItems(); }
          toast('Rappel dans 10 minutes');
        } });
    }
    if (changed) { persistItems(); render(); }
    for (const fn of RDV.tickers) { try { fn(now); } catch (e) { console.error(e); } }
    showNextAlarm();
  }

  function updAll() { const b = $('#alarm-all'); b.hidden = !showing || !queue.length; b.textContent = `Tout fermer (${queue.length + 1})`; }
  function showNextAlarm() {
    if (showing || !queue.length) return updAll();
    showing = queue.shift();
    $('#alarm-text').innerHTML = `<h2 style="margin:6px 0">${esc(showing.title)}</h2>` +
      (showing.html || `<p class="muted" style="white-space:pre-wrap">${esc(showing.body)}</p>`);
    $('#alarm-snooze').textContent = showing.snoozeLabel || 'Me rappeler dans 10 min';
    $('#alarm-snooze').hidden = !showing.onSnooze;
    $('#alarm-open').hidden = !showing.onOpen;
    updAll();
    $('#alarm-text').scrollTop = 0;
    $('#alarm').hidden = false;
    beep();
  }
  function closeAlarm(action) {
    const cur = showing;
    $('#alarm').hidden = true; showing = null;
    if (cur && action && cur[action]) cur[action]();
    showNextAlarm();
  }
  $('#alarm-ok').addEventListener('click', () => closeAlarm('onOk'));
  // Fermer : la croix, ou toucher à côté
  $('#alarm-x').addEventListener('click', () => closeAlarm('onOk'));
  $('#alarm').addEventListener('click', e => { if (e.target === $('#alarm')) closeAlarm('onOk'); });
  $('#alarm-all').addEventListener('click', () => {
    const all = [showing, ...queue.splice(0)];
    $('#alarm').hidden = true; showing = null;
    for (const c of all) { try { if (c && c.onOk) c.onOk(); } catch {} }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && showing) closeAlarm('onOk'); });
  $('#alarm-snooze').addEventListener('click', () => closeAlarm('onSnooze'));
  $('#alarm-open').addEventListener('click', () => closeAlarm('onOpen'));
  $('#alarm-speak').addEventListener('click', () => speak($('#alarm-text').innerText.replace(/[✓]/g, '')));
  $('#alarm-text').addEventListener('click', e => { if (showing && showing.onClick) showing.onClick(e); });

  setInterval(() => { checkReminders(); renderSummary(); }, 20000);
  setInterval(render, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); checkReminders(); } });

  // ---------- Agenda du téléphone (.ics) ----------
  function icsDate(d) { return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`; }
  function icsText(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, m => '\\' + m); }
  function downloadICS(list) {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mes Rendez-vous//FR', 'CALSCALE:GREGORIAN'];
    for (const it of list) {
      const s = parseStart(it.start);
      lines.push('BEGIN:VEVENT', `UID:${it.id}@mes-rendez-vous`, `DTSTAMP:${icsDate(new Date())}`,
        `DTSTART:${icsDate(s)}`, `DTEND:${icsDate(endOf(it))}`, `SUMMARY:${icsText(it.title + (it.person ? ' avec ' + it.person : ''))}`);
      if (it.place) lines.push(`LOCATION:${icsText(it.place)}`);
      if (it.notes) lines.push(`DESCRIPTION:${icsText(it.notes)}`);
      if (it.remind >= 0) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(it.title)}`, `TRIGGER:-PT${it.remind}M`, 'END:VALARM');
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    saveFile((list.length === 1 ? list[0].title : 'rendez-vous').replace(/[^\w\u00C0-\u017F -]/g, '') + '.ics', lines.join('\r\n'), 'text/calendar');
  }

  // Enregistrer un fichier : en ligne sur claude.ai via la capacité « downloads », sinon téléchargement classique
  async function saveFile(filename, text, type) {
    try {
      const dl = window.claude?.use ? await window.claude.use('downloads') : null;
      if (dl) { await dl.save({ filename, data: new Blob([text], { type }) }); return; }
    } catch (e) { toast('Fichier non enregistré'); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type })); a.download = filename;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------- Sauvegarde ----------
  $('#btn-export').addEventListener('click', () => {
    const extra = {}; for (const b of RDV.backups) Object.assign(extra, b.get());
    saveFile(`rendez-vous-${dayKey(new Date())}.json`, JSON.stringify({ app: 'mes-rendez-vous', version: 1, items, ...extra }, null, 2), 'application/json');
  });
  $('#btn-import').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const list = Array.isArray(data) ? data : (data.items || []);
      if (!Array.isArray(list)) throw 0;
      const ids = new Set(items.map(x => x.id));
      let n = 0;
      for (const it of list) if (it && it.id && it.start && !ids.has(it.id)) { items.push(newItem(it)); n++; }
      let m = 0; for (const b of RDV.backups) m += b.restore(data) || 0;
      save(); toast(`${n} rendez-vous et ${m} tâche(s) restaurée(s)`);
    } catch { toast('Fichier de sauvegarde illisible.'); }
    e.target.value = '';
  });

  // ---------- Petit message ----------
  let toastTimer;
  function toast(msg, action, label = 'Modifier') {
    const t = $('#toast');
    t.innerHTML = esc(msg) + (action ? ` <button class="link" style="color:#a5b4fc;margin-left:8px">${label}</button>` : '');
    if (action) t.querySelector('button').onclick = () => { t.hidden = true; action(); };
    t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 4500);
  }

  // Ouvrir un rendez-vous depuis une notification
  navigator.serviceWorker?.addEventListener('message', e => {
    if (!e.data?.open) return;
    const it = items.find(x => x.id === e.data.open);
    if (it) { setMode('rdv'); openForm(it.id); } else for (const fn of RDV.openers) fn(e.data.open);
  });

  // ---------- Deux espaces : Rendez-vous / Pense-bêtes ----------
  function setMode(m) {
    document.body.dataset.mode = m;
    $('#mode-rdv').hidden = m !== 'rdv';
    $('#mode-memo').hidden = m !== 'memo';
    $('#mode-plan').hidden = m !== 'plan';
    document.querySelectorAll('.mode-switch button').forEach(b => b.classList.toggle('active', b.dataset.mode === m));
    $('#fab').setAttribute('aria-label', m === 'memo' ? 'Nouvelle tâche' : m === 'plan' ? 'Ajouter' : 'Nouveau rendez-vous');
    try { localStorage.setItem('rdv.mode.v2', m); } catch {}
    for (const fn of RDV.renderers) fn();
  }
  document.querySelectorAll('.mode-switch button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));


  // Icônes au trait (style pro), couleur = couleur du texte
  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
    check: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8 12.5 3 3 5-6"/>',
    mic: '<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    belloff: '<path d="M6 16V11a6 6 0 0 1 9.5-4.9M18 11v5l1.5 2H8M10 20.5a2 2 0 0 0 4 0M3 3l18 18"/>',
    speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8.5 3v4M15.5 3v4"/>',
    play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>',
    task: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.2 1.2L7 5M3.5 12l1.2 1.2L7 11M3.5 18l1.2 1.2L7 17"/>',
    pause: '<rect x="6.5" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none"/>',
    back: '<path d="m15 5-7 7 7 7"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    bolt: '<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z"/>',
    chat: '<path d="M4 5.5h16v10H9l-5 4z"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
    done: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 3 3 5-6"/>',
    trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
    person: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
    pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
  };
  const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

  // ---------- Indicateur « Enregistré » ----------
  let chipT = null;
  function saveChip(state, text) {
    const c = document.getElementById('save-chip'); if (!c) return;
    c.hidden = false; c.className = 'save-chip ' + state;
    c.innerHTML = (state === 'ok' ? ic('done') : state === 'warn' ? '⚠️ ' : '<i class="spin"></i>') + esc(text);
    clearTimeout(chipT);
    if (state === 'ok') chipT = setTimeout(() => c.classList.add('calm'), 2500);
  }
  // Sans espace en ligne (appli installée) : tout est gardé sur le téléphone, on le montre à chaque changement
  const CLOUD = !!(window.claude && typeof window.claude.use === 'function');
  if (!CLOUD) {
    RDV.savers.push(() => saveChip('ok', 'Enregistré'));
    setTimeout(() => saveChip('ok', 'Enregistré'), 0);
    setTimeout(() => { const c = document.getElementById('save-chip'); if (c) c.classList.add('calm'); }, 0);
  }

  // ---------- Écouter au lieu de lire ----------
  let ttsP = null, curLine = null;
  // Vitesse de la voix (1 = normal) : réglable, plus rapide par défaut
  let rate = (() => { try { return +localStorage.getItem('rdv.voice.rate') || 1.2; } catch { return 1.2; } })();
  const getTts = async () => { if (!ttsP && window.claude?.use) { ttsP = window.claude.use('tts'); ttsP.then(t => { if (!t) return; if (t.onState) t.onState(({ state }) => { playerState(state === 'speaking' || state === 'paused'); if (state === 'idle' && curLine) { curLine(-1); } }); if (t.onLine) t.onLine(({ id }) => { if (curLine && id && id.startsWith('L')) curLine(+id.slice(1)); }); }).catch(() => {}); } return ttsP ? await ttsP : null; };
  const clean = t => String(t || '').replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim();
  // Lire une ou plusieurs lignes ; onLine(i) est appelé quand la ligne i commence
  async function speakLines(lines, onLine) {
    lines = lines.map(clean).filter(Boolean);
    if (!lines.length) return;
    try {
      const t = await getTts();
      if (t) {
        curLine = onLine || null;
        playerState(true);
        await t.speak(lines.map((text, i) => ({ text: text.slice(0, 1900), id: 'L' + i })), { language: 'fr', rate });
        if (onLine) onLine(-1);
        return;
      }
    } catch (e) { if (onLine) onLine(-1); if (e && e.code !== 'not_granted' && e.code !== 'rate_limited') return; }
    if ('speechSynthesis' in window) {
      speechSynthesis.cancel(); playerState(true);
      const watch = setInterval(() => { if (!speechSynthesis.speaking && !speechSynthesis.pending) { clearInterval(watch); playerState(false); onLine && onLine(-1); } }, 800);
      lines.forEach((text, i) => {
        const u = new SpeechSynthesisUtterance(text); u.lang = 'fr-FR'; u.rate = rate;
        u.onstart = () => onLine && onLine(i);
        if (i === lines.length - 1) u.onend = () => { playerState(false); onLine && onLine(-1); };
        speechSynthesis.speak(u);
      });
    } else toast('La lecture à voix haute n’est pas disponible ici');
  }
  function speak(text) { return speakLines([String(text || '').slice(0, 1900)]); }
  async function stopSpeak() {
    try { const t = ttsP ? await ttsP : null; if (t && t.stop) t.stop(); } catch {}
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    playerState(false);
  }
  // Petite barre « lecture en cours » : vitesse et arrêt
  function playerState(on) {
    let bar = document.getElementById('player');
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'player'; bar.className = 'player'; bar.hidden = true;
      bar.innerHTML = '<span class="pl-wave" aria-hidden="true"><i></i><i></i><i></i></span><span class="pl-lbl">Lecture</span>' +
        [1, 1.2, 1.5].map(r => `<button data-rate="${r}">${String(r).replace('.', ',')}×</button>`).join('') + '<button class="pl-stop" aria-label="Arrêter la lecture">⏹</button>';
      bar.addEventListener('click', async e => {
        const r = e.target.closest('[data-rate]');
        if (r) { rate = +r.dataset.rate; try { localStorage.setItem('rdv.voice.rate', rate); } catch {} markRate(); const t = ttsP ? await ttsP.catch(() => null) : null; if (t && t.setRate) t.setRate(rate); return; }
        if (e.target.closest('.pl-stop')) stopSpeak();
      });
      document.body.append(bar);
    }
    const markRate = () => bar.querySelectorAll('[data-rate]').forEach(b => b.classList.toggle('on', +b.dataset.rate === rate));
    markRate();
    bar.hidden = !on;
  }

  // ---------- Animations ----------
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fx = {
    pop(el) { if (calm || !el) return; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); },
    confetti() {
      if (calm) return;
      const box = document.createElement('div'); box.className = 'confetti';
      const bits = ['🎉', '✨', '⭐', '✅', '🎊', '💪'];
      for (let i = 0; i < 26; i++) {
        const b = document.createElement('span');
        b.textContent = bits[i % bits.length];
        b.style.left = (5 + Math.random() * 90) + '%';
        b.style.animationDelay = (Math.random() * 0.4) + 's';
        b.style.fontSize = (18 + Math.random() * 18) + 'px';
        box.append(b);
      }
      document.body.append(box); setTimeout(() => box.remove(), 2600);
    },
  };

  // Outils partagés avec memos.js
  Object.assign(RDV, { ic, saveChip, speak, speakLines, stopSpeak, fx, esc, pad, dayKey, fmtDay, fmtTime, startOfDay, addDays, norm, uid, notify, toast, setMode, askNotifOnce,
    pushAlarm: a => { queue.push(a); showNextAlarm(); }, checkReminders,
    getItems: () => items,
    openItem: id => openForm(id),
    addItem: data => { const it = { id: uid(), duration: 5, cat: 'perso', remind: 0, ...data }; items.push(it); save(); return it.id; },
    deleteItem: id => { const it = items.find(x => x.id === id); if (!it) return; items = items.filter(x => x !== it); save(); toast('🗑️ « ' + it.title + ' » effacé', () => { items.push(it); save(); }, 'Annuler'); },
    doneItem: id => { const it = items.find(x => x.id === id); if (!it) return; it.done = true; save(); toast('Bravo, « ' + it.title + ' » est fait ✅', () => { it.done = false; save(); }, 'Annuler'); },
    clearDoneItems: () => { const gone = items.filter(x => x.done); if (!gone.length) return; items = items.filter(x => !x.done); save(); toast(`🗑️ ${gone.length} rendez-vous fait${gone.length > 1 ? 's' : ''} effacé${gone.length > 1 ? 's' : ''}`, () => { items = items.concat(gone); save(); }, 'Annuler'); },
    newItem: draft => openForm(null, draft || {}),
    catOf,
    replaceItems: list => { items = list; try { localStorage.setItem(KEY, JSON.stringify(items)); } catch {} render(); } });

  // Exposé pour les tests
  window.__rdv = { parseQuick };

  render();
  // Le planning s'ouvre en premier (sauf si on a choisi un autre espace depuis)
  let savedMode = 'plan'; try { savedMode = localStorage.getItem('rdv.mode.v2') || 'plan'; } catch {}
  setMode(['plan', 'rdv', 'memo'].includes(savedMode) ? savedMode : 'plan');
  // laisser memos.js s'installer avant la première vérification
  window.addEventListener('load', checkReminders);
})();
