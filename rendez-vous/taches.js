/* ⭐ Mes tâches, tout affiché sur l'accueil, tâche par tâche :
   par quoi commencer, quand la faire (avec un rappel à l'heure), combien de temps ça prend,
   toutes les étapes, le conseil, et le bouton pour ouvrir la bonne appli (AliExpress, Doctolib…).
   L'appli choisie une fois est retenue (et gardée en ligne dans la version claude.ai). */
(() => {
  'use strict';
  const R = window.RDV;
  const { esc, dayKey, startOfDay, addDays, uid, toast, notify } = R;
  const $ = s => document.querySelector(s);
  const box = $('#plan-tasks');
  if (!box) return;

  // ---------- Applis et sites ----------
  const APPS = {
    aliexpress: { n: 'AliExpress', ic: '🛒', c: '#e62e04', u: 'https://www.aliexpress.com/' },
    amazon: { n: 'Amazon', ic: '📦', c: '#232f3e', u: 'https://www.amazon.fr/' },
    doctolib: { n: 'Doctolib', ic: '🩺', c: '#107aca', u: 'https://www.doctolib.fr/' },
    ameli: { n: 'Ameli', ic: '💳', c: '#0c419a', u: 'https://www.ameli.fr/' },
    mdph: { n: 'MDPH en ligne', ic: '🏛️', c: '#5b3c88', u: 'https://mdphenligne.cnsa.fr/' },
    caf: { n: 'CAF', ic: '👨‍👩‍👧', c: '#0069b4', u: 'https://www.caf.fr/' },
    impots: { n: 'Impôts', ic: '🧾', c: '#000091', u: 'https://www.impots.gouv.fr/' },
    francetravail: { n: 'France Travail', ic: '💼', c: '#1d1d8f', u: 'https://www.francetravail.fr/' },
    francerenov: { n: 'France Rénov’', ic: '🌡️', c: '#00a95f', u: 'https://france-renov.gouv.fr/' },
    claude: { n: 'Claude', ic: '✳️', c: '#d97757', u: 'https://claude.ai/new' },
    hostinger: { n: 'Hostinger', ic: '💻', c: '#673de6', u: 'https://hpanel.hostinger.com/' },
    gmail: { n: 'Gmail', ic: '✉️', c: '#d93025', u: 'https://mail.google.com/' },
    whatsapp: { n: 'WhatsApp', ic: '💬', c: '#25d366', u: 'https://wa.me/' },
    leboncoin: { n: 'Leboncoin', ic: '🏷️', c: '#ec5a13', u: 'https://www.leboncoin.fr/' },
    google: { n: 'Mots de passe Google', ic: '🔐', c: '#1a73e8', u: 'https://passwords.google.com/' },
    maps: { n: 'Maps', ic: '🗺️', c: '#34a853', u: 'https://www.google.com/maps' },
  };
  // Choix proposés d'office (vous pouvez toujours changer)
  const RULES = [
    ['aliexpress', /ali ?ex+pres+/],
    ['amazon', /amazon/],
    ['doctolib', /doctolib|medecin|docteur|dentiste|kine|ophtalmo|dermato|gyneco|prendre (le |un )?(rendez-vous|rdv)/],
    ['mdph', /mdph/],
    ['ameli', /ameli|cpam|carte vitale|secu/],
    ['caf', /\bcaf\b/],
    ['impots', /impot/],
    ['francetravail', /france travail|pole emploi/],
    ['francerenov', /pompe a chaleur|renov|isolation/],
    ['claude', /vitrine|etiquette|affiche|flyer|promo|devis|claude/],
    ['hostinger', /\bsite\b/],
    ['google', /mots? de passe/],
    ['whatsapp', /whatsapp/],
    ['gmail', /mail/],
  ];
  const norm = t => (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ');
  const STOP = new Set('faire finir prendre changer pour avec dans les des une sur qu il faut plan grosse petite commande enlever etre avoir mettre'.split(' '));
  const keyword = t => norm(t).split(/[^a-z0-9]+/).filter(w => w.length > 3 && !STOP.has(w)).sort((a, b) => b.length - a.length)[0] || '';

  // Ce que vous avez choisi : un mot-clé → une appli (gardé sur l'appareil et en ligne)
  const AKEY = 'rdv.apps.v1';
  let learned = (() => { try { return JSON.parse(localStorage.getItem(AKEY)) || []; } catch { return []; } })();
  function saveLearned() {
    try { localStorage.setItem(AKEY, JSON.stringify(learned)); } catch {}
    for (const fn of R.savers) fn('apps', learned);
  }
  R.getApps = () => learned;
  R.replaceApps = list => { learned = Array.isArray(list) ? list : []; try { localStorage.setItem(AKEY, JSON.stringify(learned)); } catch {} render(); };

  const resolve = a => !a ? null : typeof a === 'string' ? (APPS[a] ? { id: a, ...APPS[a] } : null) : (a.u ? { n: a.n || 'Lien', ic: a.ic || '🔗', c: a.c || '#4f46e5', u: a.u } : null);
  function guessApp(text) {
    const t = norm(text);
    for (const l of learned) if (l.kw && t.includes(l.kw)) return l.app === 'none' ? 'none' : resolve(l.app);
    for (const [id, re] of RULES) if (re.test(t)) return resolve(id);
    return null;
  }
  // L'appli d'une tâche : votre choix, sinon un choix retenu, sinon une proposition
  function appOf(m) {
    if (m.app === 'none') return null;
    if (m.app) return resolve(m.app);
    const g = guessApp(m.title + ' ' + (m.notes || ''));
    return g === 'none' ? null : g;
  }
  function stepApp(s, m) {
    const g = guessApp(s.t);
    if (!g || g === 'none') return null;
    const ta = appOf(m);
    return ta && ta.u === g.u ? null : g; // pas deux fois le même bouton
  }
  // Claude s'ouvre avec la demande déjà écrite
  function claudeUrl(m, s) {
    const todo = m.steps.filter(x => !x.ok).map(x => '- ' + x.t).join('\n');
    const q = s ? `Aide-moi à faire ceci : « ${s.t} » (pour ma tâche « ${m.title} »). Explique-moi simplement, étape par étape, et prépare ce que tu peux pour moi.`
      : `Aide-moi à faire ma tâche : « ${m.title} »${m.notes ? ' (' + m.notes + ')' : ''}.${todo ? '\nIl me reste :\n' + todo : ''}\nExplique-moi simplement par quoi commencer, et prépare ce que tu peux pour moi (textes, listes, modèles).`;
    return 'https://claude.ai/new?q=' + encodeURIComponent(q);
  }
  const forTask = (a, m, s) => a && a.u === APPS.claude.u ? { ...a, u: claudeUrl(m, s) } : a;
  const appBtn = (a, small) => `<a class="app-btn${small ? ' sm' : ''}" style="--ac:${a.c}" href="${esc(a.u)}" target="_blank" rel="noopener">${a.ic} ${esc(a.n)} ↗</a>`;

  // ---------- Temps ----------
  const DEF_MIN = { 0: 20, 1: 10, 2: 30, 3: 60 };
  const stepMin = s => s.min || DEF_MIN[s.lvl || 0];
  const fmtMin = n => n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ' ' + String(n % 60).padStart(2, '0') : ''}`;
  const left = m => m.steps.filter(s => !s.ok).reduce((n, s) => n + stepMin(s), 0) || (m.steps.length ? 0 : 30);
  const total = m => m.steps.reduce((n, s) => n + stepMin(s), 0) || 30;
  const parseDay = k => { const [y, mo, d] = k.split('-').map(Number); return new Date(y, mo - 1, d); };
  const daysLeft = m => m.deadline ? Math.round((parseDay(m.deadline) - startOfDay(new Date())) / 864e5) : null;
  const icTask = m => m.ic || window.iconFor(m.title + ' ' + (m.notes || ''), '📌');
  const icStep = s => s.ic || window.iconFor(s.t, '▶️');
  const LVL = { 1: '🟢', 2: '🟡', 3: '🔴' };
  const hm = t => { const [h, mi] = t.split(':'); return +h + 'h' + (mi !== '00' ? mi : ''); };
  function dayLabel(k) {
    const n = Math.round((parseDay(k) - startOfDay(new Date())) / 864e5);
    if (n === 0) return 'Aujourd’hui'; if (n === 1) return 'Demain'; if (n === -1) return 'Hier';
    const s = parseDay(k).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  const fmtStart = ts => { const d = new Date(ts); return dayKey(d) === dayKey(new Date()) ? 'aujourd’hui' : 'le ' + d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }); };
  const planDate = m => { if (!m.planDay) return null; const [h, mi] = (m.planTime || '10:00').split(':').map(Number); const d = parseDay(m.planDay); d.setHours(h, mi, 0, 0); return d; };

  const open = () => (R.getMemos ? R.getMemos() : []).filter(m => !m.done);

  // ---------- Par quoi commencer ----------
  // Commencée > en retard / limite proche > prévue aujourd'hui > la plus rapide
  function why(m) {
    const d = daysLeft(m), today = dayKey(new Date());
    if (m.startedAt) return { p: 0, t: 'déjà commencée, finissez-la' };
    if (d !== null && d < 0) return { p: 1, t: 'elle est en retard' };
    if (d !== null && d <= 2) return { p: 1, t: d === 0 ? 'à finir aujourd’hui' : `à finir dans ${d} jour${d > 1 ? 's' : ''}` };
    if (m.planDay && m.planDay <= today) return { p: 2, t: 'prévue aujourd’hui' };
    return { p: 3, t: `la plus rapide (≈ ${fmtMin(left(m))})` };
  }
  function order(a, b) {
    const wa = why(a), wb = why(b);
    if (wa.p !== wb.p) return wa.p - wb.p;
    const da = daysLeft(a), db = daysLeft(b);
    if (da !== null && db !== null && da !== db) return da - db;
    const pa = planDate(a), pb = planDate(b);
    if (pa && pb && +pa !== +pb) return pa - pb;
    if (pa && !pb) return -1; if (pb && !pa) return 1;
    return left(a) - left(b) || (b.created || 0) - (a.created || 0);
  }

  // ---------- Affichage ----------
  function card(m, first) {
    const app = forTask(appOf(m), m), d = daysLeft(m), pd = planDate(m), now = new Date();
    const done = m.steps.filter(s => s.ok).length, tot = m.steps.length;
    const flag = d === null ? '' : d < 0 ? `<span class="pt-flag late">⚠️ En retard</span>` : d === 0 ? `<span class="pt-flag late">⚠️ Aujourd’hui</span>` : d === 1 ? `<span class="pt-flag soon">Limite demain</span>` : d <= 7 ? `<span class="pt-flag">J-${d}</span>` : '';
    const status = m.startedAt ? `<span class="tk-st on">🔄 Commencée ${fmtStart(m.startedAt)}</span>` : `<span class="tk-st">⏸️ Pas commencée</span>`;
    const when = pd ? `<button class="tk-when${pd < now ? ' late' : ''}" data-twhen="${m.id}">🗓️ ${dayLabel(m.planDay)} à ${hm(m.planTime || '10:00')} <u>changer</u></button>`
      : `<button class="tk-when none" data-twhen="${m.id}">🗓️ Quand ? <u>choisir</u></button>`;
    const steps = m.steps.map((s, i) => {
      const sa = !s.ok && forTask(stepApp(s, m), m, s);
      return `<li class="${s.ok ? 'ok' : ''}"><button class="tk-box" data-ttick="${m.id}" data-i="${i}" aria-label="${s.ok ? 'Pas encore fait' : 'Fait'}">${s.ok ? '✓' : ''}</button>
        <span class="ic-s">${icStep(s)}</span><span class="tk-st-t">${esc(s.t)}<small>${s.lvl ? LVL[s.lvl] + ' ' : ''}${fmtMin(stepMin(s))}</small></span>${sa ? appBtn(sa, true) : ''}</li>`;
    }).join('');
    return `<article class="tk-card${first ? ' first' : ''}${d !== null && d <= 0 ? ' urgent' : ''}" data-tid="${m.id}">
      ${first ? `<div class="tk-reco">👉 Par ici pour commencer</div>` : ''}
      <div class="tk-top"><div class="pt-ic">${icTask(m)}</div>
        <div class="tk-h"><div class="pt-title">${esc(m.title)} ${flag}</div>${status}</div>
        ${m.startedAt ? `<button class="tk-stop" data-tstop="${m.id}" aria-label="Arrêter">✕ Arrêter</button>` : ''}</div>
      ${m.notes ? `<p class="tk-notes">${esc(m.notes)}</p>` : ''}
      <div class="tk-meta">${when}<span class="tk-time">⏱️ ${m.startedAt && done ? `reste ≈ ${fmtMin(left(m))} <small>sur ${fmtMin(total(m))}</small>` : `≈ ${fmtMin(total(m))}`}</span></div>
      ${tot ? `<div class="pt-bar"><i style="width:${Math.round(done / tot * 100)}%"></i></div>` : ''}
      ${tot ? `<ol class="tk-steps">${steps}</ol>` : `<p class="muted tk-nosteps">Pas encore d’étapes — <button class="linkish" data-tedit="${m.id}">les ajouter</button></p>`}
      ${m.advice ? `<p class="tk-adv">💡 ${esc(m.advice)}</p>` : ''}
      <div class="tk-act">
        ${m.startedAt ? '' : `<button class="btn primary tk-go" data-tgo="${m.id}">▶️ Commencer</button>`}
        ${app ? appBtn(app) : ''}
        <button class="tk-app" data-tapp="${m.id}">${app ? '✎ autre appli' : '🔗 Lien vers une appli'}</button>
      </div>
      <div class="tk-fix"><button data-tedit="${m.id}">✏️ Modifier</button><button data-tdel="${m.id}">🗑️ Effacer</button></div>
    </article>`;
  }

  function render() {
    const list = open().sort(order);
    box.hidden = !list.length;
    if (!list.length) { box.innerHTML = ''; return; }
    const sum = list.reduce((n, m) => n + left(m), 0);
    const first = list[0], unplanned = list.filter(m => !m.planDay).length;
    box.innerHTML = `<div class="pt-head"><strong>⭐ Mes tâches</strong><span class="pt-count">${list.length} tâche${list.length > 1 ? 's' : ''} · ≈ ${fmtMin(sum)}</span><button class="speak" data-tspeak aria-label="Écouter">🔊</button></div>
      <div class="tk-guide">👉 Commencez par <b>${esc(first.title)}</b> : ${why(first).t}.
        ${unplanned ? `<button class="btn tk-org" data-torg>🗓️ Organiser ma semaine <small>(${unplanned} sans jour)</small></button>` : ''}</div>` +
      list.map((m, i) => card(m, i === 0)).join('') +
      `<button class="tk-new" data-tnew>＋ Ajouter une tâche</button>`;
  }
  R.renderTaches = render;

  // ---------- Organiser ma semaine ----------
  const SLOTS = ['10:00', '15:00'];
  function busy(day, time) {
    const [h, mi] = time.split(':').map(Number);
    const from = new Date(day); from.setHours(h, mi, 0, 0);
    const to = new Date(from.getTime() + 90 * 6e4);
    const appts = (R.getItems ? R.getItems() : []).filter(it => it.start && !it.done && it.start.slice(0, 10) === dayKey(day));
    return appts.some(it => {
      if (!/T\d{2}:\d{2}/.test(it.start)) return false;
      const s = new Date(it.start), e = new Date(s.getTime() + (it.duration || 60) * 6e4);
      return s < to && e > from;
    }) || open().some(m => m.planDay === dayKey(day) && (m.planTime || '10:00') === time);
  }
  function organise() {
    const todo = open().filter(m => !m.planDay).sort(order);
    const now = new Date();
    let day = startOfDay(now), n = 0, guard = 0;
    while (todo.length && guard++ < 60) {
      for (const t of SLOTS) {
        if (!todo.length) break;
        const [h, mi] = t.split(':').map(Number);
        const at = new Date(day); at.setHours(h, mi, 0, 0);
        if (at < new Date(now.getTime() + 15 * 6e4) || busy(day, t)) continue;
        const m = todo.shift(); m.planDay = dayKey(day); m.planTime = t; m.planFired = ''; n++;
      }
      day = addDays(day, 1);
    }
    R.saveMemos();
    toast(`🗓️ ${n} tâche${n > 1 ? 's' : ''} rangée${n > 1 ? 's' : ''} dans la semaine — touchez la date pour changer`);
    R.speak && R.speak(`J'ai rangé ${n} tâches dans votre semaine. Vous aurez un rappel à chaque fois.`);
  }

  // ---------- Dialogue « Quand ? » ----------
  const wdlg = $('#when-dlg'), wform = $('#when-form');
  let wId = null;
  function openWhen(id) {
    const m = open().find(x => x.id === id); if (!m) return;
    wId = id;
    $('#when-title').textContent = icTask(m) + ' ' + m.title;
    wform.day.value = m.planDay || dayKey(new Date());
    wform.time.value = m.planTime || '10:00';
    $('#when-clear').hidden = !m.planDay;
    wdlg.showModal();
  }
  wform.addEventListener('click', e => {
    const q = e.target.closest('[data-wq]'); if (!q) return;
    const [k, t] = q.dataset.wq.split(' ');
    wform.day.value = dayKey(addDays(startOfDay(new Date()), +k)); if (t) wform.time.value = t;
  });
  wform.addEventListener('submit', e => {
    e.preventDefault();
    if (e.submitter && e.submitter.value === 'cancel') return wdlg.close();
    const m = open().find(x => x.id === wId); if (!m) return wdlg.close();
    if (e.submitter && e.submitter.id === 'when-clear') { m.planDay = ''; m.planTime = ''; }
    else { m.planDay = wform.day.value; m.planTime = wform.time.value || '10:00'; }
    m.planFired = '';
    wdlg.close(); R.saveMemos();
    toast(m.planDay ? `🗓️ Prévu ${dayLabel(m.planDay).toLowerCase()} à ${hm(m.planTime)} — je vous le rappellerai` : 'Date retirée');
  });

  // ---------- Dialogue « Quelle appli ? » ----------
  const adlg = $('#app-dlg'), aform = $('#app-form');
  let aId = null;
  function openApps(id) {
    const m = open().find(x => x.id === id); if (!m) return;
    aId = id;
    const cur = appOf(m);
    $('#app-title').textContent = icTask(m) + ' ' + m.title;
    $('#app-grid').innerHTML = Object.entries(APPS).map(([k, a]) => `<button type="button" class="app-pick${cur && cur.u === a.u ? ' on' : ''}" style="--ac:${a.c}" data-apick="${k}"><span>${a.ic}</span>${esc(a.n)}</button>`).join('') +
      `<button type="button" class="app-pick" data-apick="none"><span>🚫</span>Aucune</button>`;
    aform.n.value = ''; aform.u.value = '';
    adlg.showModal();
  }
  function choose(app) {
    const m = open().find(x => x.id === aId); if (!m) return;
    m.app = app;
    const kw = keyword(m.title);
    if (kw) { learned = learned.filter(l => l.kw !== kw); learned.push({ id: 'kw-' + kw, kw, app, at: Date.now() }); saveLearned(); }
    adlg.close(); R.saveMemos();
    const a = resolve(app);
    toast(a ? `${a.ic} ${a.n} retenu${kw ? ` pour « ${kw} »` : ''}` : 'Aucune appli pour cette tâche');
  }
  aform.addEventListener('click', e => { const p = e.target.closest('[data-apick]'); if (p) choose(p.dataset.apick); });
  aform.addEventListener('submit', e => {
    e.preventDefault();
    if (e.submitter && e.submitter.value === 'cancel') return adlg.close();
    let u = aform.u.value.trim(); if (!u) return toast('Collez l’adresse du site');
    if (!/^(https?:|tel:|mailto:)/i.test(u)) u = 'https://' + u;
    try { new URL(u); } catch { return toast('Adresse pas valide'); }
    choose({ n: aform.n.value.trim() || new URL(u).hostname.replace(/^www\./, ''), u, ic: '🔗' });
  });

  // ---------- Clics ----------
  box.addEventListener('click', e => {
    const t = e.target;
    const tick = t.closest('[data-ttick]');
    if (tick) { R.fx.pop(tick); return setTimeout(() => R.tickStep(tick.dataset.ttick, +tick.dataset.i), 250); }
    const go = t.closest('[data-tgo]');
    if (go) {
      const m = open().find(x => x.id === go.dataset.tgo); if (!m) return;
      m.startedAt = Date.now(); R.saveMemos();
      const nx = m.steps.find(s => !s.ok);
      toast('▶️ C’est parti !');
      R.speak && R.speak(`C'est parti pour ${m.title}.` + (nx ? ` Première étape : ${nx.t}.` : ''));
      return;
    }
    const st = t.closest('[data-tstop]');
    if (st) {
      const m = open().find(x => x.id === st.dataset.tstop); if (!m) return;
      const before = { startedAt: m.startedAt, oks: m.steps.map(x => x.ok) };
      delete m.startedAt; m.steps.forEach(x => { x.ok = false; }); R.saveMemos();
      return toast('⏹️ Arrêtée — la tâche est revenue comme au début', () => { m.startedAt = before.startedAt; m.steps.forEach((x, i) => { x.ok = before.oks[i]; }); R.saveMemos(); }, 'Annuler');
    }
    const del = t.closest('[data-tdel]');
    if (del) {
      const m = open().find(x => x.id === del.dataset.tdel); if (!m) return;
      if (confirm('Effacer la tâche « ' + m.title + ' » ?')) R.deleteMemo(m.id);
      return;
    }
    if (t.closest('[data-tnew]')) return R.newMemo();
    const w = t.closest('[data-twhen]'); if (w) return openWhen(w.dataset.twhen);
    const ap = t.closest('[data-tapp]'); if (ap) return openApps(ap.dataset.tapp);
    const ed = t.closest('[data-tedit]'); if (ed) return R.openMemo(ed.dataset.tedit);
    if (t.closest('[data-torg]')) return organise();
    if (t.closest('[data-tspeak]')) {
      const list = open().sort(order);
      const sum = list.reduce((n, m) => n + left(m), 0);
      return R.speak(`Vous avez ${list.length} tâche${list.length > 1 ? 's' : ''}, environ ${fmtMin(sum).replace('h', 'heures').replace('min', 'minutes')} en tout. Commencez par ${list[0].title}, ${why(list[0]).t}. ` +
        list.map(m => { const nx = m.steps.find(s => !s.ok); return m.title + (m.planDay ? `, prévue ${dayLabel(m.planDay).toLowerCase()} à ${hm(m.planTime || '10:00').replace('h', ' heures ')}` : '') + (nx ? ' : ' + nx.t : '') + '.'; }).join(' '));
    }
  });

  // ---------- Rappel à l'heure prévue ----------
  R.tickers.push(now => {
    for (const m of open()) {
      const pd = planDate(m); if (!pd) continue;
      const key = m.planDay + ' ' + (m.planTime || '10:00');
      if (pd > now || m.planFired === key || now - pd > 12 * 3600e3) continue;
      m.planFired = key; R.saveMemos();
      const nx = m.steps.find(s => !s.ok), app = forTask(appOf(m), m);
      notify('⏰ C’est le moment : ' + m.title, nx ? '👉 ' + nx.t : 'À faire maintenant', 'plan-' + m.id);
      R.pushAlarm({
        title: '⏰ C’est le moment',
        html: `<p><b>${icTask(m)} ${esc(m.title)}</b></p>${nx ? `<p>👉 ${esc(nx.t)} <span class="muted">· ≈ ${fmtMin(stepMin(nx))}</span></p>` : ''}<p class="muted">En tout ≈ ${fmtMin(left(m))}</p>${app ? `<p>${appBtn(app)}</p>` : ''}`,
        snoozeLabel: 'Dans 1 h',
        onSnooze: () => { const d = new Date(Date.now() + 3600e3); m.planDay = dayKey(d); m.planTime = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); m.planFired = ''; R.saveMemos(); toast('Rappel dans 1 heure'); },
        onOpen: () => { if (!m.startedAt) { m.startedAt = Date.now(); R.saveMemos(); } R.setMode('plan'); },
      });
      R.speak && R.speak(`C'est le moment : ${m.title}.` + (nx ? ` ${nx.t}.` : ''));
    }
  });

  R.renderers.push(render);
  render();
})();
