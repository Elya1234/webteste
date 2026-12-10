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
  const stepMin = s => adj(s.min || DEF_MIN[s.lvl || 0]);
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
    if (m.planDay) return { p: 3, t: `prévue ${dayLabel(m.planDay).toLowerCase()} à ${hm(m.planTime || '10:00')}` };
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

  // ---------- Votre rythme : les temps s'ajustent à vous ----------
  // Quand vous utilisez le minuteur, on compare le temps réel au temps prévu.
  const SKEY = 'rdv.speed.v1';
  let speeds = (() => { try { return JSON.parse(localStorage.getItem(SKEY)) || []; } catch { return []; } })();
  function factor() {
    if (speeds.length < 3) return 1;
    const s = [...speeds].sort((a, b) => a - b), f = s[Math.floor(s.length / 2)];
    return Math.min(2, Math.max(0.5, f));
  }
  function learnSpeed(real, est) {
    if (!est || real < 1) return;
    speeds.push(Math.min(3, Math.max(0.3, real / est))); speeds = speeds.slice(-20);
    try { localStorage.setItem(SKEY, JSON.stringify(speeds)); } catch {}
  }
  const adj = n => Math.max(1, Math.round(n * factor()));

  const HOME_MAX = 5;
  // ---------- Accueil : le chemin des tâches ----------
  function node(m, i, first) {
    const d = daysLeft(m), pd = planDate(m), done = m.steps.filter(s => s.ok).length, tot = m.steps.length;
    const late = d !== null && d < 0;
    const when = pd ? `${R.ic('cal')}${dayLabel(m.planDay).replace(/ \d+ \S+$/, '')} ${hm(m.planTime || '10:00')}` : `${R.ic('cal')}<em>à planifier</em>`;
    return `<li class="node${first ? ' first' : ''}${m.startedAt ? ' started' : ''}${late ? ' late' : ''}" data-topen="${m.id}">
      <span class="dot">${m.startedAt ? '🔄' : i + 1}</span>
      <span class="n-ic">${icTask(m)}</span>
      <div class="n-body"><b>${esc(m.title)}</b>
        <small><span>${when}</span><span>${R.ic('clock')}${fmtMin(left(m))}</span>${tot ? `<span>${done}/${tot} étapes</span>` : ''}</small>
        ${tot ? `<i class="n-bar"><i style="width:${Math.round(done / tot * 100)}%"></i></i>` : ''}</div>
      <span class="chev">›</span>
    </li>`;
  }
  function render() {
    const list = open().sort(order);
    box.hidden = false;
    if (!list.length) {
      const none = !(R.getMemos() || []).length;
      box.innerHTML = `<div class="pt-head"><strong>Mes tâches</strong></div>` + (none
        ? `<div class="tk-guide tk-import"><b>Vos tâches ne sont pas encore sur ce téléphone</b><span class="tk-guide-why">Touchez le bouton, puis choisissez le fichier « mes-taches.json » (dans Fichiers ou Téléchargements).</span>
            <button class="btn primary" data-timport>${R.ic('task')} Récupérer mes tâches</button></div>`
        : `<p class="tk-guide">Plus rien à faire. Bravo !</p>`) + `<button class="tk-new" data-tnew>＋ Ajouter une tâche</button>`;
      renderPage(); return;
    }
    const sum = list.reduce((n, m) => n + left(m), 0);
    const first = list[0], unplanned = list.filter(m => !m.planDay).length;
    box.innerHTML = `<div class="pt-head"><strong>Mes tâches</strong><span class="pt-count">${list.length} en cours · ≈ ${fmtMin(sum)}</span><button class="speak" data-tspeak aria-label="Écouter">${R.ic('speaker')}</button></div>
      <div class="tk-guide"><span class="tk-guide-k">À faire en premier</span> <b>${esc(first.title)}</b><span class="tk-guide-why">${why(first).t.charAt(0).toUpperCase() + why(first).t.slice(1)}</span>
        ${unplanned ? `<button class="btn tk-org" data-torg>${R.ic('cal')} Organiser ma semaine <small>(${unplanned} sans jour)</small></button>` : ''}</div>
      <ol class="path">${list.slice(0, HOME_MAX).map((m, i) => node(m, i, i === 0)).join('')}</ol>
      ${list.length > HOME_MAX ? `<button class="tk-more" data-tall>Voir les ${list.length - HOME_MAX} autres tâches <span>›</span></button>` : ''}
      ${R.doneCount && R.doneCount() ? `<button class="tk-donelink" data-tdonelist>${R.ic('done')} ${R.doneCount()} tâche${R.doneCount() > 1 ? 's' : ''} terminée${R.doneCount() > 1 ? 's' : ''} — voir</button>` : ''}
      <button class="tk-new" data-tnew>＋ Ajouter une tâche</button>`;
    renderPage();
  }
  R.renderTaches = render;

  // ---------- Onglet Tâches : liste compacte rangée par jour ----------
  function group(m) {
    const d = daysLeft(m), pd = planDate(m), today = dayKey(new Date());
    if (d !== null && d < 0) return 0;
    if (m.startedAt || (m.planDay && m.planDay === today) || d === 0) return 1;
    if (!m.planDay) return 5;
    const n = Math.round((parseDay(m.planDay) - startOfDay(new Date())) / 864e5);
    return n === 1 ? 2 : n <= 7 ? 3 : 4;
  }
  const GROUPS = ['En retard', 'Aujourd’hui', 'Demain', 'Cette semaine', 'Plus tard', 'À planifier'];
  function row(m) {
    const tot = m.steps.length, done = m.steps.filter(s => s.ok).length, nx = m.steps.find(s => !s.ok), pd = planDate(m);
    if (m.done) return `<li class="trow done" data-topen="${m.id}"><span class="n-ic">${icTask(m)}</span>
      <div class="tr-body"><b>${esc(m.title)}</b><small>${R.ic('check')} Terminée${m.doneAt ? ' ' + fmtStart(m.doneAt) : ''}</small></div><button class="tr-undo" data-rundo="${m.id}">Remettre</button></li>`;
    const meta = [pd ? `${R.ic('cal')}${dayLabel(m.planDay).replace(/ \d+ \S+$/, '')} ${hm(m.planTime || '10:00')}` : '', `${R.ic('clock')}${fmtMin(left(m))}`, tot ? `${done}/${tot}` : ''].filter(Boolean).map(x => `<span>${x}</span>`).join('');
    return `<li class="trow${m.startedAt ? ' started' : ''}" data-topen="${m.id}"><span class="n-ic">${icTask(m)}</span>
      <div class="tr-body"><b>${esc(m.title)}</b>
        ${nx ? `<span class="tr-next"><em>${m.startedAt ? 'En cours' : 'À faire'}</em> ${esc(nx.t)}</span>` : ''}
        <small>${meta}</small>
        ${tot ? `<i class="n-bar"><i style="width:${Math.round(done / tot * 100)}%"></i></i>` : ''}</div>
      <button class="tr-done" data-rdone="${m.id}" aria-label="Tâche finie">${R.ic('check')}<span>Fini</span></button></li>`;
  }
  R.renderTaskList = (el, mode) => {
    const all = R.getMemos() || [];
    if (mode === 'done') {
      const l = all.filter(m => m.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
      el.innerHTML = l.length ? `<ul class="tlist">${l.map(row).join('')}</ul>` : `<div class="empty"><p>Rien de terminé pour l’instant.</p></div>`;
      return;
    }
    const l = open().sort(order);
    if (!l.length) { el.innerHTML = `<div class="empty"><p>Plus aucune tâche en cours. Bravo !</p><button class="tk-new" data-tnew>＋ Ajouter une tâche</button></div>` + doneSection(all); return; }
    const g = [[], [], [], [], [], []];
    l.forEach(m => g[group(m)].push(m));
    el.innerHTML = g.map((x, i) => x.length ? `<h3 class="tgroup${i === 0 ? ' late' : ''}">${GROUPS[i]}<span>${x.length} · ≈ ${fmtMin(x.reduce((n, m) => n + left(m), 0))}</span></h3><ul class="tlist">${x.map(row).join('')}</ul>` : '').join('')
      + (g[5].length ? `<button class="btn tk-org" data-torg>${R.ic('cal')} Placer les ${g[5].length} tâches sans jour dans ma semaine</button>` : '')
      + doneSection(all);
  };
  // En bas : tout ce qui est terminé, le plus récent d'abord
  let showAllDone = false;
  function doneSection(all) {
    const d = all.filter(m => m.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
    if (!d.length) return '';
    const shown = showAllDone ? d : d.slice(0, 5);
    return `<h3 class="tgroup tdone-h" id="done-sec">${R.ic('done')}Terminées<span>${d.length}</span></h3><ul class="tlist tdone">${shown.map(row).join('')}</ul>`
      + (d.length > shown.length ? `<button class="tk-more" data-alldone>Voir les ${d.length - shown.length} autres terminées <span>›</span></button>` : '');
  }
  R.doneCount = () => (R.getMemos() || []).filter(m => m.done).length;
  function onList(e) {
    const dn = e.target.closest('[data-rdone]');
    if (dn) {
      e.stopPropagation(); e.preventDefault();
      const li = dn.closest('.trow'); R.fx.pop(dn); if (li) li.classList.add('leaving');
      return setTimeout(() => R.completeMemo(dn.dataset.rdone), 320);
    }
    const un = e.target.closest('[data-rundo]');
    if (un) {
      e.stopPropagation(); e.preventDefault();
      const m = (R.getMemos() || []).find(x => x.id === un.dataset.rundo); if (!m) return;
      m.done = false; m.doneAt = null; if (m.steps.length && m.steps.every(x => x.ok)) m.steps[m.steps.length - 1].ok = false;
      R.saveMemos(); return toast('Tâche remise dans la liste');
    }
    if (e.target.closest('[data-alldone]')) { e.stopPropagation(); showAllDone = true; return R.renderMemos(); }
    const op = e.target.closest('.trow.done[data-topen]');
    if (op) { e.stopPropagation(); return; } // une tâche terminée ne s'ouvre pas : « Remettre » pour la reprendre
    onClick(e);
  }

  // ---------- La page d'une tâche ----------
  const page = $('#task-page');
  let pageId = null;
  function openTask(id) {
    if (!(R.getMemos() || []).some(m => m.id === id)) return;
    pageId = id; page.hidden = false; document.body.classList.add('page-open');
    renderPage(); page.scrollTop = 0;
    try { history.pushState({ task: id }, ''); } catch {}
  }
  function closeTask(fromHistory) {
    if (page.hidden) return;
    if (modDict) modDict.stop();
    page.hidden = true; pageId = null; document.body.classList.remove('page-open');
    if (!fromHistory) try { history.back(); } catch {}
  }
  window.addEventListener('popstate', () => closeTask(true));
  R.openTask = openTask;

  // Conseils pour aller plus vite
  const TIPS = [
    [/appel|telephon|numero|rendez-vous|rdv/, '📞 Notez en 3 mots ce que vous voulez dire avant d’appeler. Appelez le matin : moins d’attente.'],
    [/commande|commander|ali ?ex/, '📝 Faites la liste complète avant d’ouvrir le site : la commande va deux fois plus vite.'],
    [/dossier|papier|mdph|caf|formulaire|impot/, '📂 Mettez tous les papiers dans une seule pochette avant de remplir.'],
    [/devis|prix/, '🧮 Repartez d’un ancien devis, ou demandez à Claude de le rédiger en bas de cette page.'],
    [/vitrine|etiquette|affiche|promo/, '🖨️ Préparez et imprimez tout en une seule fois, puis installez.'],
    [/mot(s)? de passe/, '🔐 Le gestionnaire de mots de passe du téléphone crée et retient les mots de passe pour vous.'],
    [/\bsite\b/, '💻 Une page à la fois. Mettez en ligne même si ce n’est pas parfait, vous corrigerez après.'],
    [/pompe|chauffage|installateur|renov/, '📞 Demandez tous les devis le même jour : c’est plus facile de comparer.'],
  ];
  function fastTips(m) {
    const t = norm(m.title + ' ' + (m.notes || '') + ' ' + m.steps.map(s => s.t).join(' '));
    const out = [];
    if (m.advice) out.push('💡 ' + m.advice);
    for (const [re, tip] of TIPS) if (re.test(t)) out.push(tip);
    const rest = m.steps.filter(s => !s.ok);
    const long = rest.find(s => stepMin(s) >= 60);
    if (long) out.push(`✂️ « ${long.t} » est longue : faites-la en deux fois.`);
    out.push('⏱️ Lancez le minuteur et faites une seule étape à la fois, téléphone en silencieux.');
    const f = factor();
    if (f !== 1) out.push(`📈 Vous allez en général ${f < 1 ? 'plus vite' : 'moins vite'} que prévu : les temps sont ajustés pour vous.`);
    return out.slice(0, 5);
  }

  // Minuteur (une étape à la fois)
  const TKEY = 'rdv.timer.v1';
  let timer = (() => { try { return JSON.parse(localStorage.getItem(TKEY)); } catch { return null; } })();
  let warned = false;
  const saveTimer = () => { try { localStorage.setItem(TKEY, JSON.stringify(timer)); } catch {} };
  const elapsed = () => timer ? (timer.acc || 0) + (timer.run ? Date.now() - timer.run : 0) : 0;
  const mmss = ms => { const s = Math.floor(Math.abs(ms) / 1000); return (ms < 0 ? '+' : '') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function startTimer(m, i) {
    timer = { id: m.id, i, est: stepMin(m.steps[i]), base: m.steps[i].min || DEF_MIN[m.steps[i].lvl || 0], acc: 0, run: Date.now() }; warned = false; saveTimer();
    if (!m.startedAt) { m.startedAt = Date.now(); R.saveMemos(); } else renderPage();
  }
  function timerHtml(m) {
    const i = timer && timer.id === m.id ? timer.i : m.steps.findIndex(s => !s.ok);
    if (i < 0) return '';
    const s = m.steps[i], on = timer && timer.id === m.id && timer.i === i;
    const rest = on ? timer.est * 6e4 - elapsed() : stepMin(s) * 6e4;
    return `<div class="tp-timer${on && rest < 0 ? ' over' : ''}">
      <div class="tp-now">Étape ${i + 1}/${m.steps.length}</div>
      <div class="tp-step">${esc(s.t)}</div>
      <div class="tp-clock" id="tp-clock">${mmss(rest)}</div>
      <div class="tp-tbtn">${on
        ? `<button class="btn" data-tpause>${timer.run ? R.ic('pause') + 'Pause' : R.ic('play') + 'Reprendre'}</button><button class="btn primary" data-tdone="${i}">${R.ic('done')}Étape faite</button>`
        : `<button class="btn primary" data-tstart="${i}">${R.ic('play')}${m.startedAt ? 'Lancer le minuteur' : 'Commencer'}</button>`}</div>
    </div>`;
  }
  setInterval(() => {
    if (!timer || !timer.run) return;
    const rest = timer.est * 6e4 - elapsed();
    const c = document.getElementById('tp-clock');
    if (c && pageId === timer.id) { c.textContent = mmss(rest); c.parentElement.classList.toggle('over', rest < 0); }
    if (rest < 0 && !warned) { warned = true; toast('⏰ Le temps prévu est passé — pas grave, finissez tranquillement'); R.speak && R.speak('Le temps prévu est passé.'); }
  }, 1000);

  // Demander à Claude, qui connaît toutes vos tâches
  let sample = null, asking = false;
  if (window.claude && typeof window.claude.use === 'function') window.claude.use('sample').then(fn => { sample = fn; renderPage(); }).catch(() => {});
  const AKEY2 = 'rdv.ask.v1';
  let chats = (() => { try { return JSON.parse(localStorage.getItem(AKEY2)) || {}; } catch { return {}; } })();
  const saveChats = () => { try { localStorage.setItem(AKEY2, JSON.stringify(chats)); } catch {} };
  function context(m) {
    const now = new Date();
    const all = open().sort(order).map(x => `- ${x.title}${x.id === m.id ? ' (CELLE-CI)' : ''}${x.planDay ? ` — prévue ${x.planDay} ${x.planTime || ''}` : ''}${x.startedAt ? ' — commencée' : ''} : reste ${x.steps.filter(s => !s.ok).map(s => s.t).join(' ; ') || 'rien'}`);
    const rdv = (R.getItems ? R.getItems() : []).filter(it => it.start && !it.done && new Date(it.start.slice(0, 10)) >= startOfDay(now)).slice(0, 10).map(it => `- ${it.start.replace('T', ' ')} : ${it.title}`);
    return `Nous sommes le ${now.toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.
La personne ne travaille pas le samedi. Elle veut des réponses simples, courtes, concrètes, en français, sans jargon.
Toutes ses tâches :
${all.join('\n')}
Ses rendez-vous :
${rdv.join('\n') || 'aucun'}
La tâche dont on parle : « ${m.title} »${m.notes ? ' (' + m.notes + ')' : ''}.${(m.updates || []).length ? '\nModifications ajoutées ensuite (la plus récente compte) :\n' + m.updates.map(u => `- ${new Date(u.at).toLocaleDateString('fr-FR')} : ${u.t}`).join('\n') : ''}
Étapes : ${m.steps.map((s, i) => `${i + 1}. ${s.t}${s.ok ? ' (fait)' : ''}`).join(' ; ') || 'aucune'}`;
  }
  async function ask(m, q) {
    if (!sample || asking || !q.trim()) return;
    const c = chats[m.id] = (chats[m.id] || []).slice(-6);
    c.push({ who: 'moi', t: q.trim() }); asking = true; renderPage();
    const hist = c.slice(0, -1).map(x => (x.who === 'moi' ? 'Personne : ' : 'Toi : ') + x.t).join('\n');
    const prompt = `${context(m)}

${hist ? 'Conversation jusqu’ici :\n' + hist + '\n\n' : ''}Sa question : ${q.trim()}

Réponds directement et fais le travail quand c'est possible (écris le message, la liste, le texte, le devis…). Phrases courtes, listes avec des tirets si utile, emojis avec modération.
Réponds en JSON : {"reponse": "ta réponse"}`;
    try {
      const res = await sample.json(prompt);
      c.push({ who: 'claude', t: String(res?.reponse || '').trim() || 'Je n’ai pas su répondre, reformulez ?' });
    } catch (e) {
      c.push({ who: 'claude', t: e && e.code === 'rate_limited' ? 'Claude est très demandé, réessayez dans un moment.' : 'Claude n’a pas pu répondre, réessayez.' });
    } finally { asking = false; saveChats(); renderPage(); const last = page.querySelector('.tp-chat .msg:last-child'); if (last) last.scrollIntoView({ block: 'nearest' }); }
  }
  const QUICK = ['Comment je commence ?', 'Fais-le à ma place si tu peux', 'Écris-moi le message ou l’e-mail', 'Comment aller plus vite ?'];

  // ---------- Modifications d'un projet ----------
  const modDrafts = {};
  const isProj = m => !!(m.project || (m.notes && m.notes.length > 90) || (m.updates || []).length);
  const fmtAt = ts => { const d = new Date(ts); return (dayKey(d) === dayKey(new Date()) ? 'Aujourd’hui' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })) + ' à ' + d.getHours() + 'h' + String(d.getMinutes()).padStart(2, '0'); };
  function modsHtml(m, draft) {
    const l = (m.updates || []).slice().reverse();
    return `<section class="tp-mods">
      <div class="tp-detail-h">${R.ic('edit')}Modifications${l.length ? `<span class="tp-mods-n">${l.length}</span>` : ''}</div>
      ${l.length ? `<ol class="tp-mods-list">${l.map(u => `<li><div class="tp-mod-top"><time>${fmtAt(u.at)}</time><button class="tp-mod-x" data-moddel="${u.at}" aria-label="Effacer cette modification">${R.ic('x')}</button></div><p>${esc(u.t)}</p></li>`).join('')}</ol>` : ''}
      <form class="tp-mod-f" data-modf>
        <textarea id="tp-mod" data-id="${m.id}" rows="3" placeholder="Ajouter une modification : ce qui a changé, une nouvelle info, un prix, une date…">${esc(draft || '')}</textarea>
        <div class="tp-mod-live" hidden></div>
        <div class="tp-mod-row"><button type="button" class="btn" data-moddict>${R.ic('mic')}<span>Dicter</span></button><button class="btn primary">${R.ic('done')}Enregistrer la modification</button></div>
      </form>
    </section>`;
  }
  let modDict = null;
  function modDictToggle() {
    if (!R.dictCtl) return toast('Touchez le micro du clavier pour dicter');
    if (!modDict) modDict = R.dictCtl({
      add: t => { const ta = $('#tp-mod'); if (!ta) return; t = String(t || '').trim(); if (!t) return; ta.value = (ta.value.trim() ? ta.value.replace(/\s+$/, '') + ' ' : '') + t; modDrafts[pageId] = ta.value; },
      live: t => { const l = page.querySelector('.tp-mod-live'); if (l) l.textContent = t; },
      state: on => { const b = page.querySelector('[data-moddict]'), l = page.querySelector('.tp-mod-live'); if (b) { b.classList.toggle('on', on); b.innerHTML = R.ic(on ? 'stop' : 'mic') + `<span>${on ? 'Arrêter' : 'Dicter'}</span>`; } if (l) { l.hidden = !on; l.textContent = on ? 'Je vous écoute…' : ''; } },
      hint: () => { const ta = $('#tp-mod'); if (ta) ta.focus(); toast('Touchez le micro du clavier pour dicter'); },
    });
    modDict.toggle();
  }

  function renderPage() {
    if (!page || page.hidden || !pageId) return;
    const m = (R.getMemos() || []).find(x => x.id === pageId);
    if (!m || m.done) return closeTask();
    const app = forTask(appOf(m), m), d = daysLeft(m), pd = planDate(m), now = new Date();
    const done = m.steps.filter(s => s.ok).length, tot = m.steps.length;
    const keep = page.querySelector('#tp-q'); const draft = keep ? keep.value : '';
    const mk0 = page.querySelector('#tp-mod'), mk = mk0 && mk0.dataset.id === pageId ? mk0 : null; const modDraft = mk ? mk.value : (modDrafts[pageId] || ''); const modFocus = mk && document.activeElement === mk;
    const chat = chats[m.id] || [];
    page.innerHTML = `<header class="tp-bar"><button class="tp-back" data-tback>${R.ic('back')}Retour</button><span class="tp-bar-r">${m.startedAt ? `<button class="tk-stop" data-tstop="${m.id}">${R.ic('x')}Arrêter</button>` : ''}<button class="tp-fin-top" data-tfin="${m.id}">${R.ic('done')}Terminée</button></span></header>
      <div class="tp-in">
      <div class="tp-head"><div class="tp-ic">${icTask(m)}</div><div><h2>${esc(m.title)}</h2>
        ${m.startedAt ? `<span class="tk-st on"><i class="pill-dot"></i>En cours · commencée ${fmtStart(m.startedAt)}</span>` : `<span class="tk-st"><i class="pill-dot"></i>Pas commencée</span>`}
        ${d !== null ? `<span class="tk-st"> · ${d < 0 ? 'en retard' : d === 0 ? 'limite aujourd’hui' : 'limite ' + dayLabel(m.deadline).toLowerCase()}</span>` : ''}</div></div>
      ${m.notes ? (m.project || m.notes.length > 90
        ? `<div class="tp-detail"><div class="tp-detail-h">${R.ic('task')}Détail du projet<button data-tread="${m.id}">${R.ic('speaker')}Écouter</button></div><p>${esc(m.notes)}</p></div>`
        : `<p class="tk-notes">${esc(m.notes)}</p>`) : ''}
      ${isProj(m) ? modsHtml(m, modDraft) : ''}
      <div class="tp-facts">
        <button class="tk-when${pd ? (pd < now ? ' late' : '') : ' none'}" data-twhen="${m.id}">${R.ic('cal')}${pd ? `${dayLabel(m.planDay)} à ${hm(m.planTime || '10:00')}` : 'Quand ?'} <u>${pd ? 'changer' : 'choisir'}</u></button>
        <span class="tk-time">${R.ic('clock')}${done ? `reste ≈ ${fmtMin(left(m))} sur ${fmtMin(total(m))}` : `≈ ${fmtMin(total(m))}`}${factor() !== 1 ? ' <small>(pour vous)</small>' : ''}</span>
      </div>
      ${tot ? `<div class="pt-bar"><i style="width:${Math.round(done / tot * 100)}%"></i></div>` : ''}
      ${timerHtml(m)}
      <h3 class="tp-h">${R.ic('task')}Les étapes<span>${done}/${tot}</span></h3>
      ${tot ? `<ol class="tk-steps">${m.steps.map((s, i) => { const sa = !s.ok && forTask(stepApp(s, m), m, s); return `<li class="${s.ok ? 'ok' : ''}"><button class="tk-box" data-ttick="${m.id}" data-i="${i}" aria-label="${s.ok ? 'Pas encore fait' : 'Fait'}">${s.ok ? '✓' : ''}</button><span class="ic-s">${icStep(s)}</span><span class="tk-st-t">${esc(s.t)}<small>${s.lvl ? `<i class="lvl l${s.lvl}">${['', 'facile', 'moyen', 'difficile'][s.lvl]}</i>` : ''}${fmtMin(stepMin(s))}</small></span>${sa ? appBtn(sa, true) : ''}</li>`; }).join('')}</ol>`
        : `<p class="muted">Pas encore d’étapes — <button class="linkish" data-tedit="${m.id}">les ajouter</button></p>`}
      <div class="tk-act">${app ? appBtn(app) : ''}<button class="tk-app" data-tapp="${m.id}">${app ? R.ic('edit') + 'Autre appli' : R.ic('link') + 'Lien vers une appli'}</button></div>
      <h3 class="tp-h">${R.ic('bolt')}Pour aller plus vite</h3>
      <ul class="tp-tips">${fastTips(m).map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      <h3 class="tp-h">${R.ic('chat')}Demander à Claude</h3>
      ${sample ? `<p class="muted small-txt">Claude connaît toutes vos tâches et votre planning. Posez votre question, il fait le travail.</p>
        <div class="tp-chat">${chat.map(x => `<div class="msg ${x.who}">${esc(x.t)}${x.who === 'claude' ? `<div class="msg-act"><button data-tsay>${R.ic('speaker')}Écouter</button><button data-tcopy>${R.ic('copy')}Copier</button></div>` : ''}</div>`).join('')}${asking ? '<div class="msg claude thinking"><i></i><i></i><i></i></div>' : ''}</div>
        <div class="tp-quick">${QUICK.map(q => `<button class="chip" data-tq="${esc(q)}">${esc(q)}</button>`).join('')}</div>
        <form class="tp-ask" data-taskf><textarea id="tp-q" rows="2" placeholder="Votre question… (ou dictez avec le micro du clavier)">${esc(draft)}</textarea><button class="btn primary" ${asking ? 'disabled' : ''}>Envoyer</button></form>`
        : `<p>${appBtn({ n: 'Ouvrir Claude avec cette tâche', ic: '✳️', c: '#d97757', u: claudeUrl(m) })}</p>`}
      ${isProj(m) ? '' : modsHtml(m, modDraft)}
      <div class="tk-fix"><button data-tedit="${m.id}">${R.ic('edit')}Modifier</button><button class="fin" data-tfin="${m.id}">${R.ic('done')}C’est fait</button></div>
      <p class="tp-del"><button class="linkish" data-tdel="${m.id}">Effacer cette tâche</button></p>
      </div>`;
    if (modFocus) { const t = page.querySelector('#tp-mod'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }
  }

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
    const n = fill(open().filter(m => !m.planDay).sort(order));
    R.saveMemos();
    toast(`🗓️ ${n} tâche${n > 1 ? 's' : ''} rangée${n > 1 ? 's' : ''} du lundi au vendredi — touchez la date pour changer`);
    R.speak && R.speak(`J'ai rangé ${n} tâches dans votre semaine. Vous aurez un rappel à chaque fois.`);
  }
  // Place les tâches données dans les prochains créneaux libres (10h et 15h, du lundi au vendredi)
  function fill(todo) {
    const now = new Date();
    let day = startOfDay(now), n = 0, guard = 0;
    while (todo.length && guard++ < 60) {
      // pas de travail le samedi ni le dimanche
      if (day.getDay() === 6 || day.getDay() === 0) { day = addDays(day, 1); continue; }
      for (const t of SLOTS) {
        if (!todo.length) break;
        const [h, mi] = t.split(':').map(Number);
        const at = new Date(day); at.setHours(h, mi, 0, 0);
        if (at < new Date(now.getTime() + 15 * 6e4) || busy(day, t)) continue;
        const m = todo.shift(); m.planDay = dayKey(day); m.planTime = t; m.planFired = ''; n++;
      }
      day = addDays(day, 1);
    }
    return n;
  }
  // Une tâche prévue un jour passé et pas finie : reportée au prochain créneau libre (plus de « en retard » partout)
  function reportMissed() {
    const today = dayKey(new Date());
    const missed = open().filter(m => m.planDay && m.planDay < today).sort((a, b) => (a.planDay + (a.planTime || '')).localeCompare(b.planDay + (b.planTime || '')));
    if (!missed.length) return 0;
    missed.forEach(m => { m.planDay = ''; m.planTime = ''; });
    const n = fill(missed);
    R.saveMemos();
    toast(`🗓️ ${n} tâche${n > 1 ? 's' : ''} pas encore faite${n > 1 ? 's' : ''} : reportée${n > 1 ? 's' : ''} au prochain créneau libre`);
    return n;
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

  // ---------- Ajouter une tâche : des modèles tout prêts ----------
  const TPL = [
    { ic: '🩺', t: 'Prendre rendez-vous chez le médecin', re: /medecin|docteur|dentiste|kine|ophtalmo|rendez-vous|rdv/, s: [['Chercher le médecin sur Doctolib', '🔎', 1, 5], ['Choisir un créneau', '📅', 1, 5], ['Préparer carte Vitale et ordonnances', '💳', 1, 5]] },
    { ic: '📞', t: 'Appeler quelqu’un', re: /appel|telephon/, s: [['Noter ce que je veux dire', '📝', 1, 5], ['Appeler', '📞', 1, 10], ['Noter la réponse', '✍️', 1, 2]] },
    { ic: '📦', t: 'Commande fournisseur', re: /commande|commander|fournisseur|stock/, s: [['Vérifier ce qui manque en stock', '📋', 1, 10], ['Faire la liste des produits', '📝', 1, 15], ['Passer la commande', '🛒', 2, 20], ['Noter la date de livraison', '📅', 1, 5]] },
    { ic: '🧾', t: 'Faire un devis', re: /devis/, s: [['Noter ce que le client demande', '📝', 1, 10], ['Calculer les prix', '🧮', 2, 20], ['Écrire le devis', '✍️', 2, 20], ['Envoyer le devis', '📤', 1, 5]] },
    { ic: '🏛️', t: 'Dossier administratif', re: /dossier|papier|formulaire|mdph|administ/, s: [['Lister les papiers demandés', '📋', 1, 10], ['Rassembler les papiers', '📄', 2, 30], ['Remplir le formulaire', '✍️', 2, 40], ['Faire des copies', '🖨️', 1, 15], ['Envoyer et garder la preuve', '📮', 1, 15]] },
    { ic: '👨‍👩‍👧', t: 'Démarche CAF / impôts / Ameli', re: /caf|impot|ameli|secu|declar/, s: [['Se connecter au site', '🔑', 1, 5], ['Lire ce qui est demandé', '👀', 1, 10], ['Remplir', '✍️', 2, 20], ['Envoyer et garder la preuve', '📮', 1, 5]] },
    { ic: '💶', t: 'Payer une facture', re: /facture|payer|paiement/, s: [['Retrouver la facture', '🔎', 1, 5], ['Vérifier le montant', '👀', 1, 5], ['Payer', '💳', 1, 5], ['Ranger le justificatif', '🗂️', 1, 2]] },
    { ic: '✉️', t: 'Répondre à un courrier ou un e-mail', re: /courrier|mail|lettre|repondre/, s: [['Lire et noter ce qu’on me demande', '👀', 1, 5], ['Préparer la réponse (Claude peut l’écrire)', '✍️', 2, 15], ['Envoyer', '📤', 1, 5]] },
    { ic: '🪟', t: 'Vitrine / promotion', re: /vitrine|promo|etiquette|affiche/, s: [['Choisir les produits', '🏷️', 1, 15], ['Préparer les étiquettes', '🏷️', 1, 30], ['Imprimer les affiches', '🖨️', 1, 15], ['Installer', '🪟', 2, 60]] },
    { ic: '🛒', t: 'Faire les courses', re: /course|supermarche|acheter/, s: [['Faire la liste', '📝', 1, 10], ['Faire les courses', '🛒', 1, 45], ['Ranger', '🧺', 1, 15]] },
    { ic: '🧹', t: 'Ranger / nettoyer', re: /ranger|nettoy|menage|trier/, s: [['Choisir une seule pièce', '🚪', 1, 2], ['Trier et jeter', '🗑️', 1, 20], ['Nettoyer', '🧽', 1, 30]] },
    { ic: '🚗', t: 'Voiture au garage', re: /voiture|garage|pneu|vidange|controle tech/, s: [['Prendre rendez-vous au garage', '📞', 1, 10], ['Déposer la voiture', '🚗', 1, 20], ['Récupérer et payer', '💳', 1, 20]] },
  ];
  const GENERIC = [['Préparer ce qu’il faut', '🧰', 1, 10], ['Faire le plus gros', '💪', 2, 30], ['Vérifier et terminer', '✅', 1, 10]];
  const tdlg = $('#tpl-dlg'), tform = $('#tpl-form');
  const findTpl = title => TPL.find(x => x.re.test(norm(title)));
  function preview() {
    const v = tform.t.value.trim(), tp = v && findTpl(v);
    $('#tpl-prev').innerHTML = v ? `<b>Étapes proposées :</b> ${(tp ? tp.s : GENERIC).map(s => s[1] + ' ' + esc(s[0])).join(' → ')}` : '';
  }
  function openTpl() {
    $('#tpl-grid').innerHTML = TPL.map((x, i) => `<button type="button" class="tpl" data-tpl="${i}"><span>${x.ic}</span>${esc(x.t)}<small>${x.s.length} étapes · ≈ ${fmtMin(x.s.reduce((n, s) => n + s[3], 0))}</small></button>`).join('');
    tform.t.value = ''; preview(); tdlg.showModal();
  }
  function create(title, tp, ic) {
    const steps = (tp ? tp.s : GENERIC).map(([t, sic, lvl, min]) => ({ t, ic: sic, lvl, min, ok: false }));
    const id = R.addMemo({ title, ic: ic || (tp && tp.ic) || window.iconFor(title, '📌'), steps });
    tdlg.close(); openTask(id);
    toast('➕ Tâche ajoutée — touchez 🗓️ pour choisir quand');
  }
  tform.t.addEventListener('input', preview);
  tform.addEventListener('click', e => { const b = e.target.closest('[data-tpl]'); if (b) { const tp = TPL[+b.dataset.tpl]; create(tp.t, tp, tp.ic); } });
  tform.addEventListener('submit', e => {
    e.preventDefault();
    if (e.submitter && e.submitter.value === 'cancel') return tdlg.close();
    const v = tform.t.value.trim(); if (!v) return toast('Écrivez la tâche, ou touchez un modèle');
    create(v.charAt(0).toUpperCase() + v.slice(1), findTpl(v));
  });
  R.newTask = openTpl;
  R.tplFor = title => { const tp = findTpl(title || ''); return { ic: tp ? tp.ic : '', steps: (tp ? tp.s : GENERIC).map(([t, ic, lvl, min]) => ({ t, ic, lvl, min, ok: false })) }; };
  // Pour l'assistant vocal
  R.organise = organise;
  R.taskOrder = () => open().sort(order);
  R.whyTask = m => why(m).t;
  R.taskLeft = m => fmtMin(left(m));
  R.planTask = (id, day, time) => { const m = open().find(x => x.id === id); if (!m) return false; m.planDay = day; m.planTime = time || '10:00'; m.planFired = ''; R.saveMemos(); return true; };
  R.startTaskTimer = id => { const m = open().find(x => x.id === id); if (!m) return false; openTask(id); const i = m.steps.findIndex(x => !x.ok); if (i >= 0) startTimer(m, i); return true; };

  // ---------- Clics (accueil et page) ----------
  function onClick(e) {
    const t = e.target;
    if (t.closest('[data-tback]')) return closeTask();
    const tick = t.closest('[data-ttick]');
    if (tick) {
      R.fx.pop(tick);
      const id = tick.dataset.ttick, i = +tick.dataset.i;
      if (timer && timer.id === id && timer.i === i) { learnSpeed(elapsed() / 6e4, timer.base); timer = null; saveTimer(); }
      return setTimeout(() => R.tickStep(id, i), 250);
    }
    const st0 = t.closest('[data-tstart]');
    if (st0) { const m = open().find(x => x.id === pageId); if (m) { startTimer(m, +st0.dataset.tstart); R.speak && R.speak(m.steps[+st0.dataset.tstart].t); } return; }
    if (t.closest('[data-tpause]')) {
      if (timer.run) { timer.acc = elapsed(); timer.run = 0; } else timer.run = Date.now();
      saveTimer(); return renderPage();
    }
    const dn = t.closest('[data-tdone]');
    if (dn) {
      const i = +dn.dataset.tdone, id = timer.id;
      learnSpeed(elapsed() / 6e4, timer.base); timer = null; saveTimer();
      R.fx.pop(dn); return setTimeout(() => R.tickStep(id, i), 250);
    }
    const op = t.closest('[data-topen]'); if (op) return openTask(op.dataset.topen);
    const st = t.closest('[data-tstop]');
    if (st) {
      const m = open().find(x => x.id === st.dataset.tstop); if (!m) return;
      const before = { startedAt: m.startedAt, oks: m.steps.map(x => x.ok) };
      if (timer && timer.id === m.id) { timer = null; saveTimer(); }
      delete m.startedAt; m.steps.forEach(x => { x.ok = false; }); R.saveMemos();
      return toast('⏹️ Arrêtée — la tâche est revenue comme au début', () => { m.startedAt = before.startedAt; m.steps.forEach((x, i) => { x.ok = before.oks[i]; }); R.saveMemos(); }, 'Annuler');
    }
    const fin = t.closest('[data-tfin]');
    if (fin) { const id = fin.dataset.tfin; if (timer && timer.id === id) { timer = null; saveTimer(); } closeTask(); return R.completeMemo(id); }
    const del = t.closest('[data-tdel]');
    if (del) {
      const m = open().find(x => x.id === del.dataset.tdel); if (!m) return;
      if (confirm('Effacer complètement la tâche « ' + m.title + ' » ?')) { closeTask(); R.deleteMemo(m.id); }
      return;
    }
    if (t.closest('[data-tnew]')) return openTpl();
    if (t.closest('[data-moddict]')) return modDictToggle();
    const md = t.closest('[data-moddel]');
    if (md) {
      const m = open().find(x => x.id === pageId); if (!m || !m.updates) return;
      const i = m.updates.findIndex(u => String(u.at) === md.dataset.moddel); if (i < 0) return;
      const [u] = m.updates.splice(i, 1); R.saveMemos();
      return toast('Modification effacée', () => { m.updates.splice(i, 0, u); R.saveMemos(); }, 'Annuler');
    }
    const rd = t.closest('[data-tread]'); if (rd) { const m = open().find(x => x.id === rd.dataset.tread); if (m) R.speak(m.title + '. ' + m.notes + ((m.updates || []).length ? '. Modifications : ' + m.updates.map(u => u.t).join('. ') : '')); return; }
    if (t.closest('[data-timport]')) return $('#import-file').click();
    if (t.closest('[data-tall]')) { R.setMode('memo'); return scrollTo(0, 0); }
    if (t.closest('[data-tdonelist]')) { R.setMode('memo'); return setTimeout(() => { const d = document.getElementById('done-sec'); if (d) d.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60); }
    const w = t.closest('[data-twhen]'); if (w) return openWhen(w.dataset.twhen);
    const ap = t.closest('[data-tapp]'); if (ap) return openApps(ap.dataset.tapp);
    const ed = t.closest('[data-tedit]'); if (ed) return R.openMemo(ed.dataset.tedit);
    if (t.closest('[data-torg]')) return organise();
    const q = t.closest('[data-tq]');
    if (q) { const m = open().find(x => x.id === pageId); if (m) ask(m, q.dataset.tq); return; }
    if (t.closest('[data-tsay]')) return R.speak(t.closest('.msg').firstChild.textContent);
    if (t.closest('[data-tcopy]')) { const txt = t.closest('.msg').firstChild.textContent; (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('📋 Copié'), () => toast('Copie impossible ici')); return; }
    if (t.closest('[data-tspeak]')) {
      const list = open().sort(order);
      const sum = list.reduce((n, m) => n + left(m), 0);
      return R.speak(`Vous avez ${list.length} tâche${list.length > 1 ? 's' : ''}, environ ${fmtMin(sum).replace('h', 'heures').replace('min', 'minutes')} en tout. Commencez par ${list[0].title}, ${why(list[0]).t}. ` +
        list.map(m => { const nx = m.steps.find(s => !s.ok); return m.title + (m.planDay ? `, prévue ${dayLabel(m.planDay).toLowerCase()} à ${hm(m.planTime || '10:00').replace('h', ' heures ')}` : '') + (nx ? ' : ' + nx.t : '') + '.'; }).join(' '));
    }
  }
  box.addEventListener('click', onClick);
  const ml = $('#memo-list'); if (ml) ml.addEventListener('click', onList, true);
  page.addEventListener('click', onClick);
  page.addEventListener('input', e => { if (e.target.id === 'tp-mod' && pageId) modDrafts[pageId] = e.target.value; });
  page.addEventListener('submit', e => {
    if (e.target.closest('[data-modf]')) {
      e.preventDefault();
      const m = open().find(x => x.id === pageId), ta = $('#tp-mod');
      const v = ta ? ta.value.trim() : '';
      if (!m || !v) { if (ta) ta.focus(); return toast('Écrivez ou dictez la modification'); }
      if (modDict) modDict.stop();
      (m.updates = m.updates || []).push({ at: Date.now(), t: v });
      ta.value = ''; delete modDrafts[m.id];
      R.saveMemos(); toast('Modification enregistrée');
      return;
    }
    if (!e.target.closest('[data-taskf]')) return;
    e.preventDefault();
    const m = open().find(x => x.id === pageId), ta = $('#tp-q');
    if (m && ta.value.trim()) { const v = ta.value; ta.value = ''; ask(m, v); }
  });

  // ---------- Rappel à l'heure prévue ----------
  R.tickers.push(now => {
    let stale = false;
    for (const m of open()) {
      const pd = planDate(m); if (!pd) continue;
      const key = m.planDay + ' ' + (m.planTime || '10:00');
      if (pd > now || m.planFired === key) continue;
      // Heure passée depuis plus d'une heure (appli fermée) : pas d'alerte en retard, la tâche reste dans « Ma journée »
      if (now - pd > 3600e3) { m.planFired = key; stale = true; continue; }
      m.planFired = key; R.saveMemos();
      const nx = m.steps.find(s => !s.ok), app = forTask(appOf(m), m);
      notify('⏰ C’est le moment : ' + m.title, nx ? '👉 ' + nx.t : 'À faire maintenant', 'plan-' + m.id);
      R.pushAlarm({
        title: '⏰ C’est le moment',
        html: `<p><b>${icTask(m)} ${esc(m.title)}</b></p>${nx ? `<p>👉 ${esc(nx.t)} <span class="muted">· ≈ ${fmtMin(stepMin(nx))}</span></p>` : ''}<p class="muted">En tout ≈ ${fmtMin(left(m))}</p>${app ? `<p>${appBtn(app)}</p>` : ''}`,
        snoozeLabel: 'Dans 1 h',
        onSnooze: () => { const d = new Date(Date.now() + 3600e3); m.planDay = dayKey(d); m.planTime = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); m.planFired = ''; R.saveMemos(); toast('Rappel dans 1 heure'); },
        onOpen: () => { R.setMode('plan'); openTask(m.id); },
      });
      R.speak && R.speak(`C'est le moment : ${m.title}.` + (nx ? ` ${nx.t}.` : ''));
    }
    if (stale) R.saveMemos();
  });

  R.renderers.push(render);
  let lastDay = '';
  R.tickers.push(now => { const k = dayKey(now); if (k !== lastDay) { lastDay = k; reportMissed(); } });
  render();
  if (R.renderMemos) R.renderMemos();
})();
