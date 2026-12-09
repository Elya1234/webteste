/* ☀️ Ma journée : en haut de l'accueil, tout ce qu'il y a aujourd'hui, dans l'ordre,
   avec un seul bouton pour tout écouter (la ligne lue s'allume). */
(() => {
  'use strict';
  const R = window.RDV;
  const { esc, dayKey } = R;
  const box = document.getElementById('brief');
  if (!box) return;

  const hasTime = it => /T\d{2}:\d{2}/.test(it.start);
  const hhmm = s => s.slice(11, 16);
  const say = t => t.replace(/^(\d{1,2}):00$/, '$1 heures').replace(/^(\d{1,2}):(\d{2})$/, '$1 heures $2');
  const fmtMin = n => n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ' ' + String(n % 60).padStart(2, '0') : ''}`;
  const left = m => m.steps.filter(s => !s.ok).reduce((n, s) => n + (s.min || 20), 0);
  let reading = -1;

  function data() {
    const now = new Date(), k = dayKey(now);
    const items = (R.getItems ? R.getItems() : []).filter(it => it.start && !it.done && it.start.slice(0, 10) === k);
    const tasks = R.taskOrder ? R.taskOrder() : [];
    const rows = [];
    for (const it of items) rows.push({ t: hasTime(it) ? hhmm(it.start) : '', kind: 'rdv', title: it.title, sub: it.place || it.person || '', id: it.id,
      speech: `${hasTime(it) ? 'À ' + say(hhmm(it.start)) + ', ' : ''}rendez-vous : ${it.title}${it.place ? ', à ' + it.place : ''}.` });
    for (const m of tasks.filter(m => m.planDay === k)) {
      const nx = m.steps.find(s => !s.ok);
      rows.push({ t: m.planTime || '10:00', kind: 'task', title: m.title, sub: nx ? 'Commencer par : ' + nx.t : '', id: m.id, min: left(m),
        speech: `À ${say(m.planTime || '10:00')}, tâche : ${m.title}, environ ${fmtMin(left(m)).replace(' h', ' heure').replace('min', 'minutes')}.${nx ? ' Première étape : ' + nx.t + '.' : ''}` });
    }
    rows.sort((a, b) => (a.t || '00:00').localeCompare(b.t || '00:00'));
    const late = tasks.filter(m => m.planDay && m.planDay < k);
    const next = tasks.find(m => m.planDay !== k);
    return { rows, late, next, nRdv: items.length, nTask: rows.filter(r => r.kind === 'task').length, mins: rows.reduce((n, r) => n + (r.min || 0), 0) };
  }

  function speech(d) {
    const h = new Date().getHours();
    const lines = [`${h < 18 ? 'Bonjour' : 'Bonsoir'}. Voici votre journée : ${d.nRdv ? d.nRdv + ' rendez-vous' : 'aucun rendez-vous'}${d.nTask ? ' et ' + d.nTask + ' tâche' + (d.nTask > 1 ? 's' : '') + ' prévue' + (d.nTask > 1 ? 's' : '') : ''}.`];
    for (const r of d.rows) lines.push(r.speech);
    if (d.late.length) lines.push(`En retard : ${d.late.map(m => m.title).join(', ')}.`);
    if (!d.rows.length && d.next) lines.push(`Rien de prévu aujourd'hui. Vous pouvez avancer sur : ${d.next.title}.`);
    lines.push('Bon courage !');
    return lines;
  }

  function render() {
    const d = data(), now = new Date();
    const nowHm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    box.innerHTML = `<div class="br-top">
        <div><div class="br-kicker">Ma journée</div><div class="br-date">${now.getHours() < 12 ? 'Bonjour' : now.getHours() < 18 ? 'Bon après-midi' : 'Bonsoir'}</div><div class="br-sub">${d.rows.length ? `${d.rows.filter(r => r.t && r.t >= nowHm).length || 'Plus rien'} à venir aujourd’hui` : 'Journée libre'}</div></div>
      </div>
      <div class="br-btns">
        <button class="br-play${reading >= 0 ? ' on' : ''}" data-bplay>${reading >= 0 ? R.ic('stop') + 'Arrêter' : R.ic('play') + 'Écouter ma journée'}</button>
        <button class="br-proj" data-bproj>${R.ic('mic')}Enregistrer un projet</button>
      </div>
      <div class="br-kpis">
        <div><b>${d.nRdv}</b><span>rendez-vous</span></div>
        <div><b>${d.nTask}</b><span>tâche${d.nTask > 1 ? 's' : ''} prévue${d.nTask > 1 ? 's' : ''}</span></div>
        <div><b>${d.mins ? fmtMin(d.mins) : '—'}</b><span>de travail</span></div>
      </div>
      ${d.rows.length ? `<ol class="br-list">${d.rows.map((r, i) => `<li class="${r.kind}${reading === i + 1 ? ' reading' : ''}${r.t && r.t < nowHm ? ' past' : ''}" data-b${r.kind}="${r.id}">
          <span class="br-t">${r.t || '—'}</span><span class="br-tag">${r.kind === 'rdv' ? 'RDV' : 'Tâche'}</span>
          <span class="br-x"><b>${esc(r.title)}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span></li>`).join('')}</ol>`
        : `<p class="br-empty">Rien de prévu aujourd’hui.${d.next ? ` Conseil : avancez sur <b>${esc(d.next.title)}</b>.` : ''}</p>`}
      ${d.late.length ? `<p class="br-late">En retard : ${d.late.map(m => esc(m.title)).join(', ')}</p>` : ''}`;
  }

  box.addEventListener('click', e => {
    if (e.target.closest('[data-bproj]')) return R.newProject && R.newProject();
    if (e.target.closest('[data-bplay]')) {
      if (reading >= 0) { reading = -1; R.stopSpeak(); return render(); }
      const lines = speech(data());
      reading = 0; render();
      R.speakLines(lines, i => { reading = i; render(); });
      return;
    }
    const t = e.target.closest('[data-btask]'); if (t) return R.openTask(t.dataset.btask);
    const r = e.target.closest('[data-brdv]'); if (r) return R.openItem(r.dataset.brdv);
  });

  R.renderers.push(render);
  const prev = R.renderTaches;
  R.renderTaches = () => { if (prev) prev(); render(); };
  setInterval(() => { if (!document.querySelector('dialog[open]')) render(); }, 60000);
  render();
})();
