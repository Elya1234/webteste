/* =====================================================================
   Compta Facile — interface : routeur, menu, fenêtres, notifications.
   ===================================================================== */
'use strict';

const Pages = {};      // pages enregistrées : { titre, groupe, icone, visible(), render(params), after(params), aide }
const Actions = {};    // actions des boutons : data-act="nom"

const NAV = [
  ['Pilotage', ['accueil', 'tresorerie', 'verifications', 'calendrier', 'cloture']],
  ['Saisie', ['banque', 'operations', 'classer', 'import', 'factures', 'immos']],
  ['Déclarations', ['declarations', 'tva', 'urssaf', 'impots']],
  ['Comptabilité', ['livres', 'journal', 'grandlivre', 'balance', 'etats']],
  ['Outils', ['compte', 'donnees', 'export', 'entreprise', 'parametres', 'aide']],
];

/* Pages réservées au mode expert (le menu simple ne garde que l'essentiel) */
const EXPERT = ['calendrier', 'livres', 'journal', 'grandlivre', 'balance', 'immos'];
const expert = () => !!(Store.data && Store.data.prefs && Store.data.prefs.expert);

const ICONS = {
  tresorerie: '<path d="M3 17l5-5 4 4 8-8"/><path d="M14 8h6v6"/>',
  banque: '<path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/>',
  classer: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  verifications: '<path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  declarations: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 14l2 2 4-4"/>',
  donnees: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  compte: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  accueil: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  calendrier: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  cloture: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>',
  operations: '<path d="M7 7h13M7 12h13M7 17h13M3 7h.01M3 12h.01M3 17h.01"/>',
  import: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  factures: '<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h6M9 17h6"/>',
  immos: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  tva: '<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
  urssaf: '<path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/>',
  impots: '<path d="M3 21h18M5 21V10M19 21V10M9 21v-7M15 21v-7M2 10l10-7 10 7z"/>',
  livres: '<path d="M4 4h6a3 3 0 0 1 3 3v14a2 2 0 0 0-2-2H4zM20 4h-6a3 3 0 0 0-3 3"/><path d="M20 4v15h-7"/>',
  journal: '<path d="M4 4h16v16H4zM4 9h16M9 9v11"/>',
  grandlivre: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  balance: '<path d="M12 3v18M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',
  etats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  export: '<path d="M12 15V3M7 8l5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  entreprise: '<path d="M3 21V7l6-4v18M9 21h12V9l-6-2M13 11h2M13 15h2M5 11h2M5 15h2"/>',
  parametres: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
  aide: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
};
const icon = (n, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

const UI = {
  route: { page: 'accueil', params: {} },

  parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    const [page, q] = h.split('?');
    const params = Object.fromEntries(new URLSearchParams(q || ''));
    return { page: page || 'accueil', params };
  },
  go(hash) { if (location.hash === hash) UI.render(); else location.hash = hash; },

  render() {
    if (!Store.c) {
      if (UI.parseHash().page === 'compte' && typeof Sync !== 'undefined' && Sync.configure) {
        UI.close(); document.body.classList.add('onboarding'); UI.route = UI.parseHash();
        document.getElementById('view').innerHTML = `<p><a href="#/accueil" class="link">← Retour</a></p>${Pages.compte.render(UI.route.params)}`; Pages.compte.after(UI.route.params); return;
      }
      Onboarding.show(); return;
    }
    document.body.classList.remove('onboarding');
    UI.route = UI.parseHash();
    let p = Pages[UI.route.page];
    if (!p || (p.visible && !p.visible())) { UI.route.page = 'accueil'; p = Pages.accueil; }
    UI.renderNav();
    UI.renderTop(p);
    const view = document.getElementById('view');
    try {
      view.innerHTML = p.render(UI.route.params);
      if (p.after) p.after(UI.route.params);
    } catch (e) {
      console.error(e);
      view.innerHTML = `<div class="card"><h2>Oups, un problème d'affichage</h2><p>${U.esc(e.message)}</p><p>Vos données ne sont pas perdues. Essayez de revenir à l'accueil.</p><a class="btn" href="#/accueil">Accueil</a></div>`;
    }
    document.getElementById('aidePanel').innerHTML = `<div class="aide-head"><h3>${icon('aide')} Comment faire ?</h3><button class="icon-btn" data-act="toggleAide" aria-label="Fermer l'aide">✕</button></div><div class="aide-body">${p.aide || '<p>Pas d\'aide spécifique pour cette page.</p>'}</div>`;
    document.body.classList.remove('nav-open');
    document.title = `${p.titre} · ${APP_NAME}`;
    if (UI._scrollTop !== false) window.scrollTo(0, 0);
    UI._scrollTop = true;
  },
  /* re-rendu sans remonter en haut */
  refresh() { UI._scrollTop = false; UI.render(); },

  renderNav() {
    const c = Store.c;
    const comps = Store.companies();
    let html = `<div class="brand"><span class="logo">€</span><div><b>${APP_NAME}</b><small>Votre comptabilité, simplement</small></div></div>`;
    html += `<div class="company"><label for="companySel" class="sr">Entreprise</label><select id="companySel" data-change="switchCompany">${comps.map(x => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${U.esc(x.info.nom || 'Sans nom')}</option>`).join('')}<option value="__new">+ Ajouter une entreprise</option></select><small>${U.esc(FORMES[c.info.forme].label)}</small></div>`;
    html += '<nav>';
    NAV.forEach(([g, items]) => {
      const vis = items.filter(k => Pages[k] && (!Pages[k].visible || Pages[k].visible()) && (expert() || !EXPERT.includes(k) || UI.route.page === k || (k === 'immos' && (c.immos || []).length)));
      if (!vis.length) return;
      html += `<div class="nav-group"><span>${g}</span>`;
      vis.forEach(k => { html += `<a href="#/${k}" class="${UI.route.page === k ? 'active' : ''}">${icon(k)}<span>${Pages[k].menu || Pages[k].titre}</span>${Pages[k].badge ? Pages[k].badge() : ''}</a>`; });
      html += '</div>';
    });
    html += '</nav>';
    html += `<label class="mode-switch" title="Le mode expert affiche aussi les livres comptables, le journal, le grand livre, la balance, le calendrier et les immobilisations."><input type="checkbox" data-change="modeExpert" ${expert() ? 'checked' : ''}><i></i><span>Mode expert</span></label>`;
    html += `<div class="side-foot">${typeof AppInstall !== 'undefined' ? AppInstall.html() : ''}${typeof Sync !== 'undefined' ? Sync.badge() : '<small>Données enregistrées uniquement dans ce navigateur.<br><a href="#/export">Faire une sauvegarde</a></small>'}</div>`;
    document.getElementById('sidebar').innerHTML = html;
  },

  renderTop(p) {
    const exo = Store.exo();
    const list = Store.exoList();
    document.getElementById('topbar').innerHTML = `
      <button class="icon-btn menu-btn" data-act="toggleNav" aria-label="Menu">☰</button>
      <h1>${U.esc(p.titre)}</h1>
      <div class="top-right">
        <label class="exo-sel"><span>Exercice</span>
          <select data-change="setExo">${list.map(e => `<option value="${e.offset}" ${e.offset === exo.offset ? 'selected' : ''}>${e.label}${window.innerWidth > 860 ? ` (${U.dfr(e.debut)} → ${U.dfr(e.fin)})` : ''}</option>`).join('')}</select>
        </label>
        <button class="btn ghost small" data-act="toggleAide">${icon('aide')} <span class="hide-sm">Aide</span></button>
      </div>`;
  },

  /* ---------- Notifications ---------- */
  toast(msg, type = 'ok', ms = 3500) {
    const t = document.createElement('div');
    t.className = 'toast ' + type; t.setAttribute('role', 'status'); t.textContent = msg;
    document.getElementById('toasts').appendChild(t);
    setTimeout(() => t.classList.add('out'), ms); setTimeout(() => t.remove(), ms + 400);
  },

  /* ---------- Fenêtre modale ---------- */
  modal({ titre, body, footer = '', large = false, onOpen }) {
    UI.close();
    const m = document.createElement('div');
    m.className = 'modal-wrap'; m.id = 'modal';
    m.innerHTML = `<div class="modal ${large ? 'large' : ''}" role="dialog" aria-modal="true" aria-label="${U.esc(titre)}">
      <div class="modal-head"><h2>${U.esc(titre)}</h2><button class="icon-btn" data-act="closeModal" aria-label="Fermer">✕</button></div>
      <div class="modal-body">${body}</div>
      ${footer ? `<div class="modal-foot">${footer}</div>` : ''}</div>`;
    document.body.appendChild(m);
    m.addEventListener('mousedown', e => { if (e.target === m) UI.close(); });
    const f = m.querySelector('input:not([type=hidden]):not([type=checkbox]),select,textarea');
    if (f) setTimeout(() => f.focus(), 30);
    if (onOpen) onOpen(m);
    return m;
  },
  close() { const m = document.getElementById('modal'); if (m) m.remove(); },
  confirm(msg, onYes, { oui = 'Confirmer', danger = true } = {}) {
    UI.modal({ titre: 'Confirmation', body: `<p>${msg}</p>`, footer: `<button class="btn ghost" data-act="closeModal">Annuler</button><button class="btn ${danger ? 'danger' : ''}" id="cfYes">${oui}</button>` });
    document.getElementById('cfYes').onclick = () => { UI.close(); onYes(); };
  },

  formData(form) {
    const o = {};
    form.querySelectorAll('[name]').forEach(el => {
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else if (el.type === 'file') { /* géré à part */ }
      else o[el.name] = el.value;
    });
    return o;
  },

  /* ---------- Petits composants ---------- */
  tip: txt => `<span class="tip" tabindex="0" data-tip="${U.esc(txt)}">?</span>`,
  kpi: (lib, val, sub = '', cls = '') => `<div class="kpi ${cls}"><span>${lib}</span><b>${val}</b>${sub ? `<small>${sub}</small>` : ''}</div>`,
  empty: (titre, txt, btn = '') => `<div class="empty"><div class="empty-ico">∅</div><h3>${titre}</h3><p>${txt}</p>${btn}</div>`,
  catOptions(type, selected, { aClasser = true } = {}) {
    let h = aClasser ? `<option value="a_classer" ${selected === 'a_classer' || !selected ? 'selected' : ''}>— À classer —</option>` : '';
    const allowed = new Set(P.catsFor(type).map(c => c.id));
    GROUPES_CAT[type].forEach(([g, ids]) => {
      const items = ids.filter(id => allowed.has(id));
      if (items.length) h += `<optgroup label="${U.esc(g)}">${items.map(id => `<option value="${id}" ${selected === id ? 'selected' : ''}>${U.esc(CAT[id].label)}</option>`).join('')}</optgroup>`;
    });
    return h;
  },
  tvaOptions(sel) { return Store.rates.tvaTaux.map(t => `<option value="${t}" ${Number(sel) === Number(t) ? 'selected' : ''}>${U.nb(t, t % 1 ? 1 : 0)} %</option>`).join(''); },
  printHtml(titre, html) {
    if (U.native()) {
      // Application : document HTML autonome à ouvrir / imprimer / envoyer depuis le menu de partage
      fetch('css/print.css').then(r => r.text()).then(printCss => U.download(titre.replace(/\s+/g, '_') + '.html', `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${U.esc(titre)}</title><style>${printCss}</style></head><body>${html}</body></html>`, 'text/html')).catch(() => UI.toast('Impression impossible.', 'error'));
      return;
    }
    const w = window.open('', '_blank');
    if (!w) { UI.toast('Autorisez les fenêtres pop-up pour imprimer.', 'error'); return; }
    w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${U.esc(titre)}</title><link rel="stylesheet" href="${location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '')}css/print.css"></head><body>${html}<script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`);
    w.document.close();
  },
  csv(rows) { return '﻿' + rows.map(r => r.map(v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';')).join('\r\n'); },
};

/* ---------- Actions globales ---------- */
Actions.toggleNav = () => document.body.classList.toggle('nav-open');
Actions.toggleAide = () => document.body.classList.toggle('aide-open');
Actions.closeModal = () => UI.close();

const Changes = {
  modeExpert: el => { Store.data.prefs = Object.assign({}, Store.data.prefs, { expert: el.checked }); Store.save(); UI.renderNav(); UI.toast(el.checked ? 'Mode expert : tous les livres comptables sont dans le menu.' : 'Mode simple : le menu ne garde que l\'essentiel.'); },
  switchCompany(el) {
    if (el.value === '__new') { Onboarding.show(true); return; }
    Store.switchCompany(el.value); UI.go('#/accueil');
  },
  setExo(el) { Store.setExo(Number(el.value)); UI.refresh(); },
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const f = Actions[el.dataset.act];
  if (f) { e.preventDefault(); f(el, e); }
});
document.addEventListener('change', e => {
  const el = e.target.closest('[data-change]');
  if (el && Changes[el.dataset.change]) Changes[el.dataset.change](el, e);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { UI.close(); document.body.classList.remove('aide-open'); } });
window.addEventListener('hashchange', () => UI.render());
