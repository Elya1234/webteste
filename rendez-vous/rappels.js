/* 🔔 Rappel rapide : un message + « dans 15 min », « ce soir »… L'alarme sonne et affiche le message.
   On peut en mettre plusieurs à la suite. Rangés avec les rendez-vous (kind: 'rappel') : même sauvegarde, même alarme. */
(() => {
  'use strict';
  const R = window.RDV;
  const { esc, pad, dayKey, toast } = R;
  const home = document.getElementById('mode-plan');
  if (!home || !R.addItem) return;

  const box = document.createElement('section');
  box.id = 'quick-rem'; box.className = 'qr';
  home.prepend(box);

  const CHIPS = [['5', '5 min'], ['15', '15 min'], ['30', '30 min'], ['60', '1 h'], ['120', '2 h'], ['soir', 'Ce soir 19h'], ['demain', 'Demain 9h'], ['choix', 'Choisir…']];
  const iso = d => `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const parse = s => { const [d, t] = s.split('T'); const [y, m, dd] = d.split('-').map(Number); const [h, mi] = t.split(':').map(Number); return new Date(y, m - 1, dd, h, mi); };
  const at = it => it.snooze ? new Date(it.snooze) : parse(it.start);
  const list = () => (R.getItems() || []).filter(it => it.kind === 'rappel' && !it.done).sort((a, b) => at(a) - at(b));
  function when(d) {
    const now = new Date(), min = Math.round((d - now) / 6e4);
    const hm = `${d.getHours()}h${pad(d.getMinutes())}`;
    if (min <= 0) return 'maintenant';
    if (min < 60) return `dans ${min} min · ${hm}`;
    if (dayKey(d) === dayKey(now)) return `aujourd’hui ${hm}`;
    const tm = new Date(now); tm.setDate(tm.getDate() + 1);
    if (dayKey(d) === dayKey(tm)) return `demain ${hm}`;
    return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' }) + ' ' + hm;
  }
  function target(k) {
    const d = new Date(); d.setSeconds(0, 0);
    if (k === 'soir') { d.setHours(19, 0); if (d <= new Date()) d.setDate(d.getDate() + 1); return d; }
    if (k === 'demain') { d.setDate(d.getDate() + 1); d.setHours(9, 0); return d; }
    return new Date(d.getTime() + (+k) * 6e4);
  }

  let picking = false, dc = null;
  function render() {
    const l = list(), msg = box.querySelector('#qr-msg')?.value || '';
    box.innerHTML = `<div class="qr-head"><strong>${R.ic('bell')} Rappel rapide</strong>${l.length ? `<span class="qr-n">${l.length}</span>` : ''}</div>
      <div class="qr-in"><input id="qr-msg" type="text" maxlength="140" placeholder="Votre message : appeler Karim, sortir le linge…" autocomplete="off" enterkeyhint="done">
        <button class="qr-mic" data-qmic aria-label="Dicter le message">${R.ic('mic')}</button></div>
      <p class="qr-q">Me le rappeler :</p>
      <div class="qr-chips">${CHIPS.map(([k, t]) => `<button data-qk="${k}">${t}</button>`).join('')}</div>
      ${picking ? `<div class="qr-pick"><input id="qr-at" type="datetime-local" value="${iso(target('60'))}"><button class="btn primary" data-qok>OK</button></div>` : ''}
      ${l.length ? `<ul class="qr-list">${l.map(it => `<li><span class="qr-t${it.notified ? ' rang' : ''}">${esc(it.notified ? 'a sonné à ' + at(it).getHours() + 'h' + pad(at(it).getMinutes()) : when(at(it)))}</span><b>${esc(it.title)}</b><button class="qr-x" data-qdel="${it.id}" aria-label="Effacer ce rappel">${R.ic('x')}</button></li>`).join('')}</ul>` : ''}`;
    box.querySelector('#qr-msg').value = msg;
  }

  function add(at) {
    const inp = box.querySelector('#qr-msg'), t = inp.value.trim();
    if (!t) { inp.focus(); inp.classList.add('qr-need'); setTimeout(() => inp.classList.remove('qr-need'), 900); return toast('Écrivez d’abord le message'); }
    if (at <= new Date()) return toast('Choisissez une heure qui n’est pas encore passée');
    inp.value = ''; picking = false;
    R.addItem({ title: t, start: iso(at), kind: 'rappel', remind: 0, done: false, notified: false });
    render();
    toast(`🔔 C’est noté : « ${t} » ${when(at)}`);
    R.askNotifOnce && R.askNotifOnce();
  }

  box.addEventListener('click', e => {
    const k = e.target.closest('[data-qk]');
    if (k) { if (k.dataset.qk === 'choix') { picking = !picking; return render(); } return add(target(k.dataset.qk)); }
    if (e.target.closest('[data-qok]')) { const v = box.querySelector('#qr-at').value; if (v) add(parse(v)); return; }
    const d = e.target.closest('[data-qdel]'); if (d) { R.deleteItem(d.dataset.qdel); return render(); }
    if (e.target.closest('[data-qmic]')) {
      if (!R.dictCtl) return box.querySelector('#qr-msg').focus();
      if (!dc) dc = R.dictCtl({
        add: txt => { const inp = box.querySelector('#qr-msg'); txt = String(txt || '').trim(); if (txt) inp.value = (inp.value.trim() ? inp.value.trim() + ' ' : '') + txt; },
        live: () => {},
        state: v => { const b = box.querySelector('[data-qmic]'); if (b) b.classList.toggle('on', v); },
        hint: () => { box.querySelector('#qr-msg').focus(); toast('Touchez le micro du clavier pour dicter'); },
      });
      dc.toggle();
    }
  });
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'qr-msg') { e.preventDefault(); add(target('15')); } });

  // Ne pas redessiner pendant qu'on écrit (le message resterait, mais le clavier se fermerait)
  const typing = () => { const a = document.activeElement; return a && box.contains(a) && a.tagName === 'INPUT'; };
  const refresh = () => { if (!typing()) render(); };
  R.renderRappels = refresh;
  R.renderers.push(refresh);
  setInterval(refresh, 30000);
  R.focusQuickRem = () => { R.setMode('plan'); scrollTo(0, 0); setTimeout(() => box.querySelector('#qr-msg').focus(), 80); };
  render();
})();
