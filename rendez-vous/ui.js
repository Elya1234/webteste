/* Barre de navigation du bas (Accueil, Agenda, micro, Tâches, Ajouter) */
(() => {
  'use strict';
  const R = window.RDV;
  const $ = s => document.querySelector(s);
  const dock = $('#dock'), menu = $('#add-menu');
  if (!dock) return;
  document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = R.ic(el.dataset.icon); });

  const closePage = () => { const b = document.querySelector('#task-page:not([hidden]) [data-tback]'); if (b) b.click(); };
  const sync = () => {
    const m = document.body.dataset.mode;
    dock.querySelectorAll('[data-dock]').forEach(b => b.classList.toggle('active', b.dataset.dock === m));
    const c = $('#memo-count'), d = $('#dock-count');
    if (c && d) { d.textContent = c.textContent; d.hidden = c.hidden || !c.textContent; }
  };
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['data-mode'] });
  const mc = $('#memo-count'); if (mc) new MutationObserver(sync).observe(mc, { childList: true, attributes: true, characterData: true, subtree: true });
  sync();

  dock.addEventListener('click', e => {
    const b = e.target.closest('[data-dock]');
    if (b) { menu.hidden = true; closePage(); R.setMode(b.dataset.dock); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (e.target.closest('#dock-mic')) { menu.hidden = true; $('#mic-fab').click(); return; }
    if (e.target.closest('#dock-add')) { menu.hidden = !menu.hidden; }
  });
  menu.addEventListener('click', e => {
    const b = e.target.closest('[data-add]'); if (!b) return;
    menu.hidden = true; closePage();
    if (b.dataset.add === 'task') (R.newTask || R.newMemo)();
    else if (b.dataset.add === 'proj') R.newProject();
    else if (b.dataset.add === 'rap') R.focusQuickRem();
    else R.newItem({});
  });
  document.addEventListener('click', e => { if (!menu.hidden && !e.target.closest('#add-menu, #dock-add')) menu.hidden = true; });
})();
